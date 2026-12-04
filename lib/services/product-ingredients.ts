import "server-only";

import { and, eq } from "drizzle-orm";

import { businesses, productIngredients, products } from "@/lib/db/business/table";
import { productIngredientInputSchema } from "@/lib/db/business/validation";
import { getDrizzleClient, type Db } from "@/lib/db/client";
import { supplies } from "@/lib/db/supplies/table";
import { AppError } from "@/lib/errors/app-error";
import type { ProductItem } from "@/lib/schemas/products/products";
import {
  RECIPE_SUPPLY_DUPLICATE_MESSAGE,
  RECIPE_UNIT_FAMILY_MESSAGE,
} from "@/lib/schemas/products/fields";
import { getSupplyUnit, getSupplyUnitFamily, isRecipeUnitAllowed } from "@/lib/schemas/supplies/units";
import type { VerifiedUserId } from "@/lib/services/auth";
import { recordChanges } from "./change-log";
import type { Tx } from "./calculations";
import { getProductService, recipeChangeCollection } from "./products";
import { suppliesOwnedBy } from "./supply-ownership";

// One recipe line at a time. The product service owns the product row; this
// service owns validation and persistence of each ingredient line. Every write
// checks ownership of both the product (via businesses) and the supply, and
// leaves the recalculated product to the caller.

async function loadOwnedProduct(tx: Tx, userId: VerifiedUserId, productId: string) {
  const [owned] = await tx
    .select({ id: products.id })
    .from(products)
    .innerJoin(businesses, eq(products.businessId, businesses.id))
    .where(
      and(
        eq(products.id, productId),
        eq(businesses.ownerUserId, userId),
      ),
    )
    .limit(1);

  return owned;
}

export async function readRecipeLines(tx: Tx, productId: string) {
  return tx
    .select({
      supplyId: productIngredients.supplyId,
      quantity: productIngredients.quantity,
      unit: productIngredients.unit,
    })
    .from(productIngredients)
    .where(eq(productIngredients.productId, productId));
}

type RecipeLines = Awaited<ReturnType<typeof readRecipeLines>>;

// Each line write is a Product change so the versioning diff can emit an entry
// per (productId, supplyId). Data and record share the same transaction (R2).
async function recordRecipeChange(
  tx: Tx,
  userId: VerifiedUserId,
  productId: string,
  before: RecipeLines,
  after: RecipeLines,
) {
  const [product] = await tx
    .select()
    .from(products)
    .where(eq(products.id, productId))
    .limit(1);
  if (!product) return;

  const fields = {
    name: product.name,
    monthlyCapacity: product.monthlyCapacity,
    yieldQuantity: product.yieldQuantity,
  };

  await recordChanges(tx, userId, {
    businessId: product.businessId,
    entityType: "Product",
    entityId: productId,
    before: { ...fields, recipe: before },
    after: { ...fields, recipe: after },
    collections: recipeChangeCollection(productId),
  });
}

type ValidatedLine = {
  supplyId: string;
  quantity: string;
  unit: string;
};

/** @throws AppError VALIDATION | SUPPLY_NOT_FOUND | SUPPLY_NOT_INGREDIENT */
async function validateLine(
  tx: Tx,
  userId: VerifiedUserId,
  input: unknown,
  fieldKey: "unit" | "recipe" = "unit",
): Promise<ValidatedLine> {
  const line = productIngredientInputSchema.parse(input);
  const [supply] = await tx
    .select({ kind: supplies.kind, purchaseUnit: supplies.purchaseUnit })
    .from(supplies)
    .where(and(eq(supplies.id, line.supplyId), suppliesOwnedBy(userId)))
    .limit(1);

  if (!supply) throw new AppError("SUPPLY_NOT_FOUND");
  if (supply.kind !== "supply") throw new AppError("SUPPLY_NOT_INGREDIENT");

  if (!isRecipeUnitAllowed(getSupplyUnitFamily(supply.purchaseUnit), line.unit)) {
    throw new AppError("VALIDATION", {
      formErrors: [],
      fieldErrors: { [fieldKey]: [RECIPE_UNIT_FAMILY_MESSAGE] },
    });
  }

  return { ...line, unit: getSupplyUnit(line.unit)!.value };
}

/** @throws AppError VALIDATION when the supply is already in the recipe */
async function rejectDuplicate(
  tx: Tx,
  productId: string,
  supplyId: string,
  fieldKey: "supplyId" | "recipe" = "supplyId",
) {
  const [existing] = await tx
    .select({ id: productIngredients.id })
    .from(productIngredients)
    .where(
      and(
        eq(productIngredients.productId, productId),
        eq(productIngredients.supplyId, supplyId),
      ),
    )
    .limit(1);

  if (existing) {
    throw new AppError("VALIDATION", {
      formErrors: [],
      fieldErrors: { [fieldKey]: [RECIPE_SUPPLY_DUPLICATE_MESSAGE] },
    });
  }
}

type IngredientLine = { supplyId: string; quantity: string; unit: string };

// Used by the product service when a caller still sends the whole recipe. The
// product row owns the transaction; validation and writes stay here.
export async function insertIngredientsTx(
  tx: Tx,
  userId: VerifiedUserId,
  productId: string,
  lines: readonly IngredientLine[],
): Promise<void> {
  for (const line of lines) {
    const validated = await validateLine(tx, userId, line, "recipe");
    await rejectDuplicate(tx, productId, validated.supplyId, "recipe");
    await tx.insert(productIngredients).values({
      productId,
      supplyId: validated.supplyId,
      quantity: validated.quantity,
      unit: validated.unit,
    });
  }
}

export async function replaceIngredientsTx(
  tx: Tx,
  userId: VerifiedUserId,
  productId: string,
  lines: readonly IngredientLine[],
): Promise<void> {
  await tx.delete(productIngredients).where(eq(productIngredients.productId, productId));
  await insertIngredientsTx(tx, userId, productId, lines);
}

export async function addProductIngredientService(
  userId: VerifiedUserId,
  productId: string,
  input: unknown,
  db: Db = getDrizzleClient(),
): Promise<ProductItem | null> {
  const saved = await db.transaction(async (tx) => {
    if (!(await loadOwnedProduct(tx, userId, productId))) return null;
    const before = await readRecipeLines(tx, productId);
    const line = await validateLine(tx, userId, input);
    await rejectDuplicate(tx, productId, line.supplyId);

    await tx.insert(productIngredients).values({
      productId,
      supplyId: line.supplyId,
      quantity: line.quantity,
      unit: line.unit,
    });
    await recordRecipeChange(tx, userId, productId, before, await readRecipeLines(tx, productId));
    return true;
  });

  return saved ? getProductService(userId, productId, db) : null;
}

export async function updateProductIngredientService(
  userId: VerifiedUserId,
  productId: string,
  supplyId: string,
  input: unknown,
  db: Db = getDrizzleClient(),
): Promise<ProductItem | null> {
  const changed = await db.transaction(async (tx) => {
    if (!(await loadOwnedProduct(tx, userId, productId))) return null;
    const [existing] = await tx
      .select({ id: productIngredients.id })
      .from(productIngredients)
      .where(
        and(
          eq(productIngredients.productId, productId),
          eq(productIngredients.supplyId, supplyId),
        ),
      )
      .limit(1);
    if (!existing) return null;
    const before = await readRecipeLines(tx, productId);

    const line = await validateLine(tx, userId, input);
    if (line.supplyId !== supplyId) {
      await rejectDuplicate(tx, productId, line.supplyId);
    }

    await tx
      .update(productIngredients)
      .set({ supplyId: line.supplyId, quantity: line.quantity, unit: line.unit })
      .where(eq(productIngredients.id, existing.id));
    await recordRecipeChange(tx, userId, productId, before, await readRecipeLines(tx, productId));
    return true;
  });

  return changed ? getProductService(userId, productId, db) : null;
}

export async function removeProductIngredientService(
  userId: VerifiedUserId,
  productId: string,
  supplyId: string,
  db: Db = getDrizzleClient(),
): Promise<ProductItem | null> {
  const removed = await db.transaction(async (tx) => {
    if (!(await loadOwnedProduct(tx, userId, productId))) return false;
    const before = await readRecipeLines(tx, productId);
    const result = await tx
      .delete(productIngredients)
      .where(
        and(
          eq(productIngredients.productId, productId),
          eq(productIngredients.supplyId, supplyId),
        ),
      )
      .returning({ id: productIngredients.id });
    if (result.length > 0) {
      await recordRecipeChange(tx, userId, productId, before, await readRecipeLines(tx, productId));
    }
    return result.length > 0;
  });

  return removed ? getProductService(userId, productId, db) : null;
}

// Used by the supply-in-use dialog: drop one line without rewriting the whole
// product. Leaving the recipe empty is allowed.
export async function removeSupplyFromProductService(
  userId: VerifiedUserId,
  productId: string,
  supplyId: string,
  db: Db = getDrizzleClient(),
): Promise<ProductItem | null> {
  const product = await getProductService(userId, productId, db);
  if (!product || !product.recipe.some((item) => item.supplyId === supplyId)) return null;
  return removeProductIngredientService(userId, productId, supplyId, db);
}

export async function listProductIngredientsService(
  userId: VerifiedUserId,
  productId: string,
  db: Db = getDrizzleClient(),
): Promise<ProductItem | null> {
  return getProductService(userId, productId, db);
}
