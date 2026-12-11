import "server-only";
import type { VerifiedUserId } from "./auth";

import Decimal from "decimal.js";
import { inArray } from "drizzle-orm";

import {
  presentationPackaging,
  presentations,
} from "@/lib/db/business/table";
import { getDrizzleClient, type Db } from "@/lib/db/client";
import { supplies } from "@/lib/db/supplies/table";
import type { ProductItem } from "@/lib/schemas/products/products";

import { deriveProductVariableCosts, listProductsService, toFormQuantity } from "./products";
import { suppliesOwnedBy } from "./supply-ownership";

// One row per thing the business sells (#340, update of #321/D45). Every
// product sells through at least one presentation, so there is no synthetic
// product row anymore: "Alfajor · Unidad" and "Alfajor · Caja x6" are both real
// presentations. Cost distribution, pricing and break-even all read this list.

export type SaleRow = {
  rowId: string;
  productId: string;
  presentationId: string;
  name: string;
  capacity: number | null;
  ownMarkupPercent: string | null;
  // Exact variable cost of the row, as a decimal string with no display
  // rounding. Null when the recipe or the presentation cannot be costed.
  variableUnit: string | null;
  variableUnavailableCode: ProductItem["variableCostsUnavailableCode"];
  // Where the row's capacity is loaded.
  editHref: string;
};

export type SaleRowPresentation = {
  id: string;
  name: string;
  capacity: number | null;
  markupPercent: string | null;
  variableUnit: string | null;
};

export type SaleRowProduct = {
  productId: string;
  productName: string;
  variableUnavailableCode: ProductItem["variableCostsUnavailableCode"];
  presentations: readonly SaleRowPresentation[];
};

// A product left out of the calculation because it has no presentation (#340).
// It is skipped instead of failing the read: one broken product must not take
// down the pricing, cost or break-even screens (agreed with @alelex10).
export type SkippedSaleRow = {
  productId: string;
  productName: string;
  // Sentence the screens show as-is, so every screen words it the same. Built
  // here, next to the skip, because the read result is plain data that travels
  // to the client and the view layer must not import this server module.
  notice: string;
};

export type SaleRows = {
  rows: SaleRow[];
  // Products that could not enter the calculation. Empty once the #340 backfill
  // has run and the write guards keep every product with a presentation.
  skipped: SkippedSaleRow[];
};

function exactDecimal(
  fraction: { numerator: string; denominator: string } | null | undefined,
): string | null {
  if (!fraction) return null;
  return new Decimal(fraction.numerator).div(fraction.denominator).toString();
}

export function buildSaleRows(catalog: readonly SaleRowProduct[]): SaleRows {
  const rows: SaleRow[] = [];
  const skipped: SkippedSaleRow[] = [];

  for (const product of catalog) {
    if (product.presentations.length === 0) {
      // Skip, never throw: the read serves several screens at once and one
      // orphan product would take all of them down. The caller logs it.
      skipped.push({
        productId: product.productId,
        productName: product.productName,
        notice: `El producto ${product.productName} no tiene presentaciones y no se incluyó en el cálculo. Agregale una presentación.`,
      });
      continue;
    }

    for (const presentation of product.presentations) {
      rows.push({
        rowId: presentation.id,
        productId: product.productId,
        presentationId: presentation.id,
        name: `${product.productName} · ${presentation.name}`,
        capacity: presentation.capacity,
        ownMarkupPercent: presentation.markupPercent,
        variableUnit: presentation.variableUnit,
        variableUnavailableCode:
          presentation.variableUnit === null ? product.variableUnavailableCode : null,
        editHref: `/products/${product.productId}/presentations`,
      });
    }
  }

  return { rows, skipped };
}

export async function listSaleRowsService(
  userId: VerifiedUserId,
  db: Db = getDrizzleClient(),
): Promise<SaleRows> {
  const catalog = await listProductsService(userId, db);
  if (catalog.length === 0) return { rows: [], skipped: [] };

  const productIds = catalog.map((product) => product.id);
  const [presentationRows, supplyRows] = await Promise.all([
    db
      .select()
      .from(presentations)
      .where(inArray(presentations.productId, productIds))
      .orderBy(presentations.createdAt, presentations.id),
    db.select().from(supplies).where(suppliesOwnedBy(userId)),
  ]);

  const presentationIds = presentationRows.map((row) => row.id);
  const packagingLines =
    presentationIds.length === 0
      ? []
      : await db
          .select()
          .from(presentationPackaging)
          .where(inArray(presentationPackaging.presentationId, presentationIds))
          .orderBy(presentationPackaging.createdAt, presentationPackaging.id);

  const packagingByPresentation = new Map<
    string,
    { supplyId: string; quantity: string; unit: string }[]
  >();
  for (const line of packagingLines) {
    const list = packagingByPresentation.get(line.presentationId) ?? [];
    list.push({
      supplyId: line.supplyId,
      quantity: toFormQuantity(line.quantity),
      unit: line.unit,
    });
    packagingByPresentation.set(line.presentationId, list);
  }

  const presentationsByProduct = new Map<string, typeof presentationRows>();
  for (const row of presentationRows) {
    const list = presentationsByProduct.get(row.productId) ?? [];
    list.push(row);
    presentationsByProduct.set(row.productId, list);
  }

  const drafts: SaleRowProduct[] = catalog.map((product) => {
    const owned = presentationsByProduct.get(product.id) ?? [];
    const forCost = owned.map((row) => ({
      id: row.id,
      name: row.name,
      unitsPerPresentation: toFormQuantity(row.unitsPerPresentation),
      packaging: packagingByPresentation.get(row.id) ?? [],
    }));
    const costs = deriveProductVariableCosts(product, supplyRows, forCost);
    const byId = new Map(
      (costs.variableCosts?.presentations ?? []).map((presentation) => [
        presentation.id,
        presentation,
      ]),
    );

    return {
      productId: product.id,
      productName: product.name,
      variableUnavailableCode: costs.variableCostsUnavailableCode,
      presentations: owned.map((row) => ({
        id: row.id,
        name: row.name,
        capacity: row.monthlyCapacity,
        markupPercent: row.markupPercent,
        variableUnit: exactDecimal(byId.get(row.id)?.exact.totalCost),
      })),
    };
  });

  const built = buildSaleRows(drafts);

  // The backfill and the write guards should make this unreachable; log it so
  // an orphan product can still be investigated (#340).
  for (const row of built.skipped) {
    console.warn(
      "[listSaleRowsService] product without presentations skipped from the calculation",
      row,
    );
  }

  return built;
}
