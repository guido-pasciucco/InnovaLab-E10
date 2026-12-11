import "server-only";

import Decimal from "decimal.js";
import { and, count, eq, inArray, ne } from "drizzle-orm";

import {
  businesses,
  presentationPackaging,
  presentations,
  products,
  type Presentation,
} from "@/lib/db/business/table";
import { savePresentationInputSchema } from "@/lib/db/business/validation";
import { getDrizzleClient, type Db } from "@/lib/db/client";
import { supplies } from "@/lib/db/supplies/table";
import { AppError } from "@/lib/errors/app-error";
import {
  PACKAGING_UNIT_FAMILY_MESSAGE,
  PRESENTATION_NAME_TAKEN_MESSAGE,
} from "@/lib/schemas/products/fields";
import type {
  PresentationItem,
  PresentationPackagingItem,
  PresentationSummaries,
  ProductPresentationsView,
} from "@/lib/schemas/presentations/presentations";
import {
  getSupplyUnit,
  isRecipeUnitAllowed,
  getSupplyUnitFamily,
} from "@/lib/schemas/supplies/units";
import type { VerifiedUserId } from "@/lib/services/auth";
import type { Tx } from "./calculations";
import { recordChanges } from "./change-log";
import {
  deriveProductVariableCosts,
  getProductService,
  packagingChangeCollection,
  toFormQuantity,
} from "./products";
import { suppliesOwnedBy } from "./supply-ownership";

// Commercial presentations of a product (P12, #298). Owner scoping: a
// presentation is reached through products → businesses.ownerUserId, and its
// packaging lines through the supply's business (suppliesOwnedBy). Costs are never persisted here: the
// view computes them on read from the current catalog, so a packaging price
// change is reflected without a recalculation step. The service validates with
// the server gate from lib/db and throws (ZodError, AppError); doors translate.

type PackagingInput = { supplyId: string; quantity: string; unit: string };

// Ids arrive from the URL or the client: a malformed one answers like a missing
// row instead of reaching Postgres as an invalid uuid.
const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value: string): boolean {
  return UUID_SHAPE.test(value);
}

const ownedProduct = (userId: VerifiedUserId, productId: string) =>
  and(
    eq(products.id, productId),
    eq(businesses.ownerUserId, userId),
  );

async function findOwnedProductId(
  db: Db | Tx,
  userId: VerifiedUserId,
  productId: string,
): Promise<string | null> {
  const [row] = await db
    .select({ id: products.id })
    .from(products)
    .innerJoin(businesses, eq(products.businessId, businesses.id))
    .where(ownedProduct(userId, productId))
    .limit(1);

  return row?.id ?? null;
}

async function findOwnedPresentation(
  db: Db | Tx,
  userId: VerifiedUserId,
  presentationId: string,
): Promise<Presentation | null> {
  const [row] = await db
    .select({ presentation: presentations })
    .from(presentations)
    .innerJoin(products, eq(presentations.productId, products.id))
    .innerJoin(businesses, eq(products.businessId, businesses.id))
    .where(
      and(
        eq(presentations.id, presentationId),
        eq(businesses.ownerUserId, userId),
      ),
    )
    .limit(1);

  return row?.presentation ?? null;
}

async function businessIdOfProduct(tx: Tx, productId: string) {
  const [row] = await tx
    .select({ businessId: products.businessId })
    .from(products)
    .where(eq(products.id, productId))
    .limit(1);
  if (!row) {
    throw new AppError("INTERNAL", undefined, { cause: "presentation owner not found" });
  }
  return row.businessId;
}

async function readPackagingLines(tx: Tx, presentationId: string) {
  return tx
    .select({
      supplyId: presentationPackaging.supplyId,
      quantity: presentationPackaging.quantity,
      unit: presentationPackaging.unit,
    })
    .from(presentationPackaging)
    .where(eq(presentationPackaging.presentationId, presentationId));
}

// Validates packaging lines against the caller's catalog.
async function resolvePackaging(
  tx: Tx,
  userId: VerifiedUserId,
  packaging: readonly PackagingInput[],
): Promise<PackagingInput[]> {
  if (packaging.length === 0) return [];

  const ids = packaging.map((line) => line.supplyId);
  const rows = await tx
    .select()
    .from(supplies)
    .where(and(suppliesOwnedBy(userId), inArray(supplies.id, ids)));

  if (rows.length !== new Set(ids).size) {
    throw new AppError("SUPPLY_NOT_FOUND");
  }
  if (rows.some((row) => row.kind !== "packaging")) {
    throw new AppError("SUPPLY_NOT_PACKAGING");
  }

  const byId = new Map(rows.map((row) => [row.id, row]));

  return packaging.map((line) => {
    const supply = byId.get(line.supplyId)!;
    const unit = getSupplyUnit(line.unit);

    if (!unit || !isRecipeUnitAllowed(getSupplyUnitFamily(supply.purchaseUnit), line.unit)) {
      throw new AppError("VALIDATION", {
        formErrors: [],
        fieldErrors: { packaging: [PACKAGING_UNIT_FAMILY_MESSAGE] },
      });
    }

    return { ...line, unit: unit.value };
  });
}

async function assertNameAvailable(
  tx: Tx,
  productId: string,
  name: string,
  exceptId?: string,
): Promise<void> {
  const [taken] = await tx
    .select({ id: presentations.id })
    .from(presentations)
    .where(
      and(
        eq(presentations.productId, productId),
        eq(presentations.name, name),
        exceptId ? ne(presentations.id, exceptId) : undefined,
      ),
    )
    .limit(1);

  if (taken) {
    throw new AppError("VALIDATION", {
      formErrors: [],
      fieldErrors: { name: [PRESENTATION_NAME_TAKEN_MESSAGE] },
    });
  }
}

async function readPresentations(
  db: Db | Tx,
  presentationRows: readonly Presentation[],
): Promise<PresentationItem[]> {
  if (presentationRows.length === 0) return [];

  const lines = await db
    .select({ line: presentationPackaging, supplyName: supplies.name })
    .from(presentationPackaging)
    .innerJoin(supplies, eq(presentationPackaging.supplyId, supplies.id))
    .where(
      inArray(
        presentationPackaging.presentationId,
        presentationRows.map((row) => row.id),
      ),
    )
    // Lines of one save share createdAt; the name keeps their order stable.
    .orderBy(presentationPackaging.createdAt, supplies.name, presentationPackaging.id);

  const linesByPresentation = new Map<string, PresentationPackagingItem[]>();
  for (const { line, supplyName } of lines) {
    const list = linesByPresentation.get(line.presentationId) ?? [];
    list.push({
      supplyId: line.supplyId,
      supplyName,
      quantity: toFormQuantity(line.quantity),
      unit: line.unit,
    });
    linesByPresentation.set(line.presentationId, list);
  }

  return presentationRows.map((row) => ({
    id: row.id,
    name: row.name,
    unitsPerPresentation: toFormQuantity(row.unitsPerPresentation),
    monthlyCapacity: row.monthlyCapacity,
    packaging: linesByPresentation.get(row.id) ?? [],
  }));
}

async function writePresentation(
  tx: Tx,
  userId: VerifiedUserId,
  productId: string,
  input: unknown,
  existingId?: string,
): Promise<PresentationItem> {
  const data = savePresentationInputSchema.parse(input);
  const businessId = await businessIdOfProduct(tx, productId);
  const [previous] = existingId
    ? await tx.select().from(presentations).where(eq(presentations.id, existingId)).limit(1)
    : [];
  const previousPackaging = existingId ? await readPackagingLines(tx, existingId) : [];
  const packaging = await resolvePackaging(tx, userId, data.packaging);
  await assertNameAvailable(tx, productId, data.name, existingId);

  const values = {
    name: data.name,
    unitsPerPresentation: String(data.unitsPerPresentation),
    monthlyCapacity: data.monthlyCapacity,
  };

  const [row] = existingId
    ? await tx
        .update(presentations)
        .set({ ...values, updatedAt: new Date() })
        .where(eq(presentations.id, existingId))
        .returning()
    : await tx
        .insert(presentations)
        .values({ ...values, productId })
        .returning();

  if (!row) {
    throw new AppError("INTERNAL", undefined, {
      cause: "writePresentation: no presentation returned",
    });
  }

  if (existingId) {
    await tx
      .delete(presentationPackaging)
      .where(eq(presentationPackaging.presentationId, existingId));
  }
  if (packaging.length > 0) {
    await tx.insert(presentationPackaging).values(
      packaging.map((line) => ({
        presentationId: row.id,
        supplyId: line.supplyId,
        quantity: line.quantity,
        unit: line.unit,
      })),
    );
  }

  const [item] = await readPresentations(tx, [row]);
  await recordChanges(tx, userId, {
    businessId,
    entityType: "Presentation",
    entityId: row.id,
    before: previous
      ? {
          productId,
          name: previous.name,
          unitsPerPresentation: previous.unitsPerPresentation,
          monthlyCapacity: previous.monthlyCapacity,
          packaging: previousPackaging,
        }
      : null,
    after: {
      productId,
      name: row.name,
      unitsPerPresentation: row.unitsPerPresentation,
      monthlyCapacity: row.monthlyCapacity,
      packaging: await readPackagingLines(tx, row.id),
    },
    collections: packagingChangeCollection(row.id),
  });
  return item!;
}

export async function getProductPresentationsService(
  userId: VerifiedUserId,
  productId: string,
  db: Db = getDrizzleClient(),
): Promise<ProductPresentationsView | null> {
  if (!isUuid(productId)) return null;

  const product = await getProductService(userId, productId, db);
  if (!product) return null;

  const presentationRows = await db
    .select()
    .from(presentations)
    .where(eq(presentations.productId, productId))
    .orderBy(presentations.createdAt, presentations.id);
  const items = await readPresentations(db, presentationRows);
  const catalog = await db.select().from(supplies).where(suppliesOwnedBy(userId));

  const usedPackagingIds = new Set(
    items.flatMap((item) => item.packaging.map((line) => line.supplyId)),
  );
  const packagingWithoutPrice = catalog
    .filter((supply) => usedPackagingIds.has(supply.id) && Number(supply.purchasePrice) === 0)
    .map((supply) => supply.id);

  return {
    product: { ...product, ...deriveProductVariableCosts(product, catalog, items) },
    presentations: items,
    packagingWithoutPrice,
  };
}

export async function createPresentationService(
  userId: VerifiedUserId,
  productId: string,
  input: unknown,
  db: Db = getDrizzleClient(),
): Promise<PresentationItem | null> {
  if (!isUuid(productId)) return null;

  return db.transaction(async (tx) => {
    const owned = await findOwnedProductId(tx, userId, productId);
    if (!owned) return null;

    return writePresentation(tx, userId, owned, input);
  });
}

export async function updatePresentationService(
  userId: VerifiedUserId,
  presentationId: string,
  input: unknown,
  db: Db = getDrizzleClient(),
): Promise<PresentationItem | null> {
  if (!isUuid(presentationId)) return null;

  return db.transaction(async (tx) => {
    const existing = await findOwnedPresentation(tx, userId, presentationId);
    if (!existing) return null;

    return writePresentation(tx, userId, existing.productId, input, existing.id);
  });
}

// Used by the supply-in-use dialog: drop one packaging line from a
// presentation, reusing the normal presentation update path so validation and
// cost computation stay in one place.
export async function removePackagingFromPresentationService(
  userId: VerifiedUserId,
  presentationId: string,
  supplyId: string,
  db: Db = getDrizzleClient(),
): Promise<PresentationItem | null> {
  if (!isUuid(presentationId)) return null;

  const [owned] = await db
    .select({ productId: presentations.productId })
    .from(presentations)
    .innerJoin(products, eq(presentations.productId, products.id))
    .innerJoin(businesses, eq(products.businessId, businesses.id))
    .where(
      and(eq(presentations.id, presentationId), eq(businesses.ownerUserId, userId)),
    )
    .limit(1);
  if (!owned) return null;

  const view = await getProductPresentationsService(userId, owned.productId, db);
  const presentation = view?.presentations.find((item) => item.id === presentationId);
  if (!presentation) return null;

  const packaging = presentation.packaging.filter((line) => line.supplyId !== supplyId);
  if (packaging.length === presentation.packaging.length) return null;

  return updatePresentationService(
    userId,
    presentationId,
    {
      name: presentation.name,
      unitsPerPresentation: presentation.unitsPerPresentation,
      // A packaging-only edit must not clear the capacity loaded in P13.
      monthlyCapacity: presentation.monthlyCapacity,
      packaging,
    },
    db,
  );
}

export async function deletePresentationService(
  userId: VerifiedUserId,
  presentationId: string,
  db: Db = getDrizzleClient(),
): Promise<boolean> {
  if (!isUuid(presentationId)) return false;

  return db.transaction(async (tx) => {
    const existing = await findOwnedPresentation(tx, userId, presentationId);
    if (!existing) return false;

    // Serialize deletes of the same product: without this lock two concurrent
    // requests both count the remaining presentations before either delete, so
    // both succeed and the product ends with none (QA396-01). The lock is taken
    // before the count so the second request sees the first delete.
    await tx
      .select({ id: products.id })
      .from(products)
      .where(eq(products.id, existing.productId))
      .for("update");

    // Every product must keep one sellable presentation (#340). Deleting the
    // product is the explicit way to remove all of them.
    const [siblings] = await tx
      .select({ total: count() })
      .from(presentations)
      .where(eq(presentations.productId, existing.productId));
    if (Number(siblings?.total ?? 0) <= 1) {
      throw new AppError("PRODUCT_PRESENTATION_REQUIRED");
    }

    const businessId = await businessIdOfProduct(tx, existing.productId);
    const before = {
      productId: existing.productId,
      name: existing.name,
      unitsPerPresentation: existing.unitsPerPresentation,
      monthlyCapacity: existing.monthlyCapacity,
      packaging: await readPackagingLines(tx, existing.id),
    };

    // presentation_packaging rows cascade with the presentation.
    await tx.delete(presentations).where(eq(presentations.id, existing.id));
    await recordChanges(tx, userId, {
      businessId,
      entityType: "Presentation",
      entityId: existing.id,
      before,
      after: null,
      collections: packagingChangeCollection(existing.id),
    });
    return true;
  });
}

/**
 * Presentation summary per product of the owner, for the products list.
 * `totalUnits` multiplies each capacity by its units per presentation, so a
 * "Caja x6" counts as six base units in the catalog total. A missing capacity
 * is not assumed as 0: it lowers `missingCapacityCount` and leaves the total
 * partial instead.
 */
export async function listPresentationSummariesByProductService(
  userId: VerifiedUserId,
  db: Db = getDrizzleClient(),
): Promise<PresentationSummaries> {
  const rows = await db
    .select({
      productId: presentations.productId,
      name: presentations.name,
      unitsPerPresentation: presentations.unitsPerPresentation,
      monthlyCapacity: presentations.monthlyCapacity,
    })
    .from(presentations)
    .innerJoin(products, eq(presentations.productId, products.id))
    .innerJoin(businesses, eq(products.businessId, businesses.id))
    .where(eq(businesses.ownerUserId, userId))
    .orderBy(presentations.createdAt, presentations.id);

  const summaries: PresentationSummaries = {};
  for (const row of rows) {
    const summary = (summaries[row.productId] ??= {
      names: [],
      totalUnits: null,
      missingCapacityCount: 0,
    });
    summary.names.push(row.name);

    if (row.monthlyCapacity === null) {
      summary.missingCapacityCount += 1;
      continue;
    }

    const units = new Decimal(row.monthlyCapacity).times(
      new Decimal(row.unitsPerPresentation),
    );
    summary.totalUnits =
      summary.totalUnits === null
        ? units.toString()
        : new Decimal(summary.totalUnits).plus(units).toString();
  }
  return summaries;
}

/** True when a presentation of any product uses the supply as packaging. */
export async function isSupplyUsedByPresentation(
  db: Db | Tx,
  supplyId: string,
): Promise<boolean> {
  const [used] = await db
    .select({ id: presentationPackaging.id })
    .from(presentationPackaging)
    .where(eq(presentationPackaging.supplyId, supplyId))
    .limit(1);
  return used !== undefined;
}
