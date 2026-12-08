import "server-only";

import { and, count, eq, inArray, or, sql, type AnyColumn, type SQL } from "drizzle-orm";

import {
  businesses,
  presentationPackaging,
  presentations,
  productIngredients,
  products,
} from "@/lib/db/business/table";
import { supplies } from "@/lib/db/supplies/table";
import type { SupplyKind } from "@/lib/schemas/supplies/fields";
import type { SupplyUsage } from "@/lib/schemas/supplies/supply-usage";
import {
  createSupplyInputSchema,
  type SupplyRow,
  updateSupplyInputSchema,
} from "@/lib/db/supplies/validation";
import { getDrizzleClient, type Db } from "@/lib/db/client";
import { AppError } from "@/lib/errors/app-error";
import { z } from "zod";
import {
  paginationSchema,
  toPaginated,
  type Paginated,
  type PaginationParams,
} from "@/lib/pagination";
import {
  getSupplyUnit,
  getSupplyUnitFamily,
  supplyUnitsMatchingMinimumUnit,
} from "@/lib/schemas/supplies/units";
import type { VerifiedUserId } from "@/lib/services/auth";
import { recordChanges } from "./change-log";
import { getOrCreateDefaultBusiness } from "./calculations";
import { isSupplyUsedByPresentation } from "./presentations";
import { suppliesOwnedBy } from "./supply-ownership";

// Supply catalog persistence (ADR 0005: the catalog lives server-side only).
// Input is validated with the server gate from lib/db, never with the client
// form contract. Owner scoping: every query and write filters by the caller's
// userId (VerifiedUserId, ADR 03). The service throws (ZodError, AppError);
// doors translate. No try/catch.

// The gate already rejected units outside the catalog; this stores the
// canonical spelling ("kilo" → "kg").
function canonicalPurchaseUnit(purchaseUnit: string): string {
  return getSupplyUnit(purchaseUnit)?.value ?? purchaseUnit;
}

// Search and the Insumos/Packaging tabs also live in the URL. They are applied
// BEFORE the limit so they see the whole catalog, not just the current page.
export const supplyListKindSchema = z.enum(["supply", "packaging"]);
export type SupplyListParams = PaginationParams & {
  kind?: string;
  q?: string;
};

// Same accent/case-insensitive normalization as the catalog search box. Postgres
// `translate` handles the Spanish accents without needing the unaccent extension.
function normalizeSearch(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function matchesSearch(column: AnyColumn, query: string) {
  const escaped = query.replace(/[\\%_]/g, "\\$&");
  return sql`lower(translate(${column}, 'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouuanAEIOUAN')) like ${`%${escaped}%`}`;
}

// One filter definition for both the page query and its count: owner, tab and
// search (name, purchase unit and the minimum unit derived from the catalog).
// Keeping them identical is what lets the page detect a page outside the
// filtered result set after a deletion.
function supplyListConditions(
  userId: VerifiedUserId,
  params: Pick<SupplyListParams, "kind" | "q">,
): SQL[] {
  const kind = supplyListKindSchema.catch("supply").parse(params.kind);
  const query = normalizeSearch(params.q ?? "");
  const conditions: SQL[] = [suppliesOwnedBy(userId), eq(supplies.kind, kind)];

  if (query) {
    const search: SQL[] = [
      matchesSearch(supplies.name, query),
      matchesSearch(supplies.purchaseUnit, query),
    ];
    // L → ml, cm → mm, docena → unidad, etc. The catalog is the source of truth
    // both here and in the table's "Unidad mínima" column.
    const derived = supplyUnitsMatchingMinimumUnit(query);
    if (derived.length > 0) search.push(inArray(supplies.purchaseUnit, derived));

    const match = or(...search);
    if (match) conditions.push(match);
  }

  return conditions;
}

export async function listSuppliesService(
  userId: VerifiedUserId,
  params: SupplyListParams,
  db: Db = getDrizzleClient(),
): Promise<Paginated<SupplyRow>> {
  // Re-validate at the service boundary: the page normalizes the URL, but a
  // service can also be called directly and pageSize must stay bounded.
  const { page, pageSize } = paginationSchema.parse(params);

  const rows = await db
    .select()
    .from(supplies)
    .where(and(...supplyListConditions(userId, params)))
    .orderBy(supplies.createdAt, supplies.id)
    .limit(pageSize + 1)
    .offset((page - 1) * pageSize);
  // Owner filter and deterministic order are unchanged: no row from another
  // user can enter a page, and pages do not overlap on equal timestamps.
  return toPaginated(rows, { page, pageSize });
}

// Total rows matching the URL filters, for detecting pages that fall out of
// range after a delete. It respects the same owner/kind/q filters as the page
// query, so a search never points the redirect at a page with no results.
export async function countSuppliesService(
  userId: VerifiedUserId,
  params: Pick<SupplyListParams, "kind" | "q">,
  db: Db = getDrizzleClient(),
): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(supplies)
    .where(and(...supplyListConditions(userId, params)));

  return Number(row?.total ?? 0);
}

// Full-catalog counters for the tabs. They ignore `q` on purpose: the labels
// say how many items the user owns of each kind, not how many are on a page.
export async function countSuppliesByKindService(
  userId: VerifiedUserId,
  db: Db = getDrizzleClient(),
): Promise<Record<SupplyKind, number>> {
  const rows = await db
    .select({ kind: supplies.kind, total: count() })
    .from(supplies)
    .where(suppliesOwnedBy(userId))
    .groupBy(supplies.kind);

  const totals: Record<SupplyKind, number> = { supply: 0, packaging: 0 };
  for (const row of rows) totals[row.kind] = Number(row.total);
  return totals;
}

// For non-list-view consumers (home summary) that need the whole catalog.
// Owner-scoped and ordered like the paginated reader, but explicitly NOT a
// list view: do not use it to render a catalog. Those pages move to their own
// pagination in the rollout tickets.
export async function listAllSuppliesService(
  userId: VerifiedUserId,
  db: Db = getDrizzleClient(),
): Promise<SupplyRow[]> {
  return db
    .select()
    .from(supplies)
    .where(suppliesOwnedBy(userId))
    .orderBy(supplies.createdAt, supplies.id);
}

export async function createSupplyService(
  userId: VerifiedUserId,
  input: unknown,
  db: Db = getDrizzleClient(),
): Promise<SupplyRow> {
  const supply = createSupplyInputSchema.parse(input);

  return db.transaction(async (tx) => {
    const business = await getOrCreateDefaultBusiness(tx, userId);
    const [row] = await tx
      .insert(supplies)
      .values({
        userId,
        businessId: business.id,
        kind: supply.kind,
        name: supply.name,
        purchasePrice: supply.purchasePrice,
        purchaseQuantity: supply.purchaseQuantity,
        purchaseUnit: canonicalPurchaseUnit(supply.purchaseUnit),
      })
      .returning();

    if (!row) {
      throw new AppError("INTERNAL", { cause: "createSupplyService: no row returned" });
    }

    await recordChanges(tx, userId, {
      businessId: business.id,
      entityType: "Supply",
      entityId: row.id,
      before: null,
      after: {
        kind: row.kind,
        name: row.name,
        purchasePrice: row.purchasePrice,
        purchaseQuantity: row.purchaseQuantity,
        purchaseUnit: row.purchaseUnit,
      },
    });

    return row;
  });
}

export async function updateSupplyService(
  userId: VerifiedUserId,
  supplyId: string,
  input: unknown,
  db: Db = getDrizzleClient(),
): Promise<SupplyRow | null> {
  const supply = updateSupplyInputSchema.parse(input);

  return db.transaction(async (tx) => {
    const business = await getOrCreateDefaultBusiness(tx, userId);
    const [existing] = await tx
      .select()
      .from(supplies)
      .where(and(eq(supplies.id, supplyId), suppliesOwnedBy(userId)))
      .limit(1);
    if (!existing) return null;

    // Another family (kg → L) would invalidate saved recipe and packaging
    // quantities; another unit of the same family (kg → g) would not.
    const changesRecipeMeaning =
      supply.kind !== existing.kind ||
      getSupplyUnitFamily(supply.purchaseUnit) !== getSupplyUnitFamily(existing.purchaseUnit);
    if (changesRecipeMeaning) {
      const [used] = await tx
        .select({ id: productIngredients.id })
        .from(productIngredients)
        .where(eq(productIngredients.supplyId, supplyId))
        .limit(1);
      if (used || (await isSupplyUsedByPresentation(tx, supplyId))) {
        throw new AppError("SUPPLY_IN_USE");
      }
    }

    const [row] = await tx
      .update(supplies)
      .set({
        kind: supply.kind,
        name: supply.name,
        purchasePrice: supply.purchasePrice,
        purchaseQuantity: supply.purchaseQuantity,
        purchaseUnit: canonicalPurchaseUnit(supply.purchaseUnit),
        updatedAt: new Date(),
      })
      .where(and(eq(supplies.id, supplyId), suppliesOwnedBy(userId)))
      .returning();

    if (!row) return null;

    // No derived cost is persisted: the next read derives it from this row.
    await recordChanges(tx, userId, {
      businessId: business.id,
      entityType: "Supply",
      entityId: supplyId,
      before: {
        kind: existing.kind,
        name: existing.name,
        purchasePrice: existing.purchasePrice,
        purchaseQuantity: existing.purchaseQuantity,
        purchaseUnit: existing.purchaseUnit,
      },
      after: {
        kind: row.kind,
        name: row.name,
        purchasePrice: row.purchasePrice,
        purchaseQuantity: row.purchaseQuantity,
        purchaseUnit: row.purchaseUnit,
      },
    });

    return row;
  });
}

// Products and presentations that still need the supply, so the catalog can
// say exactly what breaks. Owner-scoped: a foreign product never shows up here.
async function getSupplyUsages(
  userId: VerifiedUserId,
  supplyId: string,
  db: Db,
): Promise<SupplyUsage[]> {
  const recipeRows = await db
    .select({
      productId: products.id,
      productName: products.name,
    })
    .from(productIngredients)
    .innerJoin(products, eq(productIngredients.productId, products.id))
    .innerJoin(businesses, eq(products.businessId, businesses.id))
    .where(
      and(
        eq(productIngredients.supplyId, supplyId),
        eq(businesses.ownerUserId, userId),
      ),
    )
    .orderBy(products.name, products.id);

  const productIds = [...new Set(recipeRows.map((row) => row.productId))];
  const ingredientRows =
    productIds.length === 0
      ? []
      : await db
          .select({ productId: productIngredients.productId })
          .from(productIngredients)
          .where(inArray(productIngredients.productId, productIds));
  const ingredientCounts = new Map<string, number>();
  for (const row of ingredientRows) {
    ingredientCounts.set(row.productId, (ingredientCounts.get(row.productId) ?? 0) + 1);
  }

  const presentationRows = await db
    .select({
      productId: products.id,
      productName: products.name,
      presentationId: presentations.id,
      presentationName: presentations.name,
    })
    .from(presentationPackaging)
    .innerJoin(presentations, eq(presentationPackaging.presentationId, presentations.id))
    .innerJoin(products, eq(presentations.productId, products.id))
    .innerJoin(businesses, eq(products.businessId, businesses.id))
    .where(
      and(eq(presentationPackaging.supplyId, supplyId), eq(businesses.ownerUserId, userId)),
    )
    .orderBy(products.name, presentations.name);

  return [
    ...recipeRows.map((row) => ({
      kind: "recipe" as const,
      productId: row.productId,
      productName: row.productName,
      ingredientCount: ingredientCounts.get(row.productId) ?? 1,
    })),
    ...presentationRows.map((row) => ({
      kind: "presentation" as const,
      productId: row.productId,
      productName: row.productName,
      presentationId: row.presentationId,
      presentationName: row.presentationName,
    })),
  ];
}

/** @throws AppError SUPPLY_IN_USE with the usage list in `details`. */
export async function deleteSupplyService(
  userId: VerifiedUserId,
  supplyId: string,
  db: Db = getDrizzleClient(),
): Promise<boolean> {
  // Check ownership before looking at recipes: otherwise the difference
  // between SUPPLY_IN_USE and false would reveal whether another user's supply
  // is used in a recipe.
  const [existing] = await db
    .select()
    .from(supplies)
    .where(and(eq(supplies.id, supplyId), suppliesOwnedBy(userId)))
    .limit(1);

  if (!existing) {
    return false;
  }

  // A recipe or a presentation owns the quantity, not the supply: deleting it
  // would leave them pointing at nothing. SUPPLY_IN_USE carries the exact list
  // so the door can explain the impact; the deferrable FKs are the last line of
  // defense.
  const usages = await getSupplyUsages(userId, supplyId, db);
  if (usages.length > 0) {
    throw new AppError("SUPPLY_IN_USE", { usages });
  }

  return db.transaction(async (tx) => {
    const business = await getOrCreateDefaultBusiness(tx, userId);
    const [row] = await tx
      .delete(supplies)
      .where(and(eq(supplies.id, supplyId), suppliesOwnedBy(userId)))
      .returning({ id: supplies.id });

    if (row) {
      await recordChanges(tx, userId, {
        businessId: business.id,
        entityType: "Supply",
        entityId: supplyId,
        before: {
          kind: existing.kind,
          name: existing.name,
          purchasePrice: existing.purchasePrice,
          purchaseQuantity: existing.purchaseQuantity,
          purchaseUnit: existing.purchaseUnit,
        },
        after: null,
      });
    }

    return row !== undefined;
  });
}

export async function getUserDefaultBusiness(
  userId: VerifiedUserId,
  db: Db = getDrizzleClient(),
): Promise<{ id: string; name: string } | null> {
  const [row] = await db
    .select({ id: businesses.id, name: businesses.name })
    .from(businesses)
    .where(eq(businesses.ownerUserId, userId))
    .limit(1);

  return row ?? null;
}
