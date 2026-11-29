import "server-only";

import { and, eq, inArray } from "drizzle-orm";
import type { CatalogSupply } from "@/lib/calc/adaptCatalogVariableCosts";
import { deriveProductCosts } from "@/lib/calc/deriveProductCosts";

import {
  businesses,
  presentationPackaging,
  presentations,
  productIngredients,
  products,
  type Product,
  type ProductIngredient,
} from "@/lib/db/business/table";
import { saveProductInputSchema } from "@/lib/db/business/validation";
import { getDrizzleClient, type Db } from "@/lib/db/client";
import { supplies } from "@/lib/db/supplies/table";
import { AppError } from "@/lib/errors/app-error";
import { RECIPE_UNIT_FAMILY_MESSAGE } from "@/lib/schemas/products/fields";
import type {
  ProductItem,
  ProductRecipeItem,
} from "@/lib/schemas/products/products";
import {
  getSupplyUnit,
  isRecipeUnitAllowed,
  getSupplyUnitFamily,
} from "@/lib/schemas/supplies/units";
import type { VerifiedUserId } from "@/lib/services/auth";
import { getOrCreateDefaultBusiness, type Tx } from "./calculations";
import { recordChanges, type CollectionChangeSpec } from "./change-log";

// Recipe rows are rewritten on every save, so their surrogate ids are not
// stable. The change log keys each line by the business key instead.
function recipeChangeCollection(productId: string): Record<string, CollectionChangeSpec> {
  return {
    recipe: {
      entityType: "ProductIngredient",
      keyField: "supplyId",
      fields: ["quantity", "unit"],
      idPrefix: `${productId}:`,
    },
  };
}

// Product + recipe persistence for the catalog (#255). Owner scoping:
// products are reached through businesses.ownerUserId and recipe lines through
// supplies.userId. The service validates with the server gate from lib/db,
// never with the client form contract. It throws (ZodError, AppError); doors
// translate. No try/catch.

type RecipeInput = { supplyId: string; quantity: string; unit: string };

type RecipeSupply = {
  name: string;
  purchaseUnit: string;
};

type ResolvedRecipeLine = RecipeInput;

function toYieldQuantity(value: number | null): string | null {
  return value === null ? null : String(value);
}

export type ProductVariableCostsState = Pick<
  ProductItem,
  "variableCosts" | "variableCostsUnavailableCode"
>;

/** A presentation as the cost engine reads it: units plus packaging lines. */
export type PresentationForCost = {
  id: string;
  name: string;
  unitsPerPresentation: string;
  packaging: { supplyId: string; quantity: string; unit: string }[];
};

/**
 * Computes a current cost from source records without using rounded output.
 * Presentations are optional: the persisted product cost never includes them,
 * while the P12 view (#298) passes them to get each presentation's cost.
 *
 * The derivation lives in lib/calc so the product form can show the exact
 * same value while the user is still editing the draft.
 */
export function deriveProductVariableCosts(
  product: Pick<ProductItem, "yieldQuantity" | "recipe">,
  catalog: readonly CatalogSupply[],
  presentations: readonly PresentationForCost[] = [],
): ProductVariableCostsState {
  const { costs, unavailableCode } = deriveProductCosts(product, catalog, presentations);
  return { variableCosts: costs, variableCostsUnavailableCode: unavailableCode };
}

// numeric(14,4) always returns four decimals ("250.0000"). The recipe form
// accepts up to four and must be able to round-trip the saved value, so the API
// trims trailing zeros without changing the stored precision.
export function toFormQuantity(value: string): string {
  if (!value.includes(".")) return value;

  const trimmed = value.replace(/0+$/, "").replace(/\.$/, "");
  return trimmed === "" ? "0" : trimmed;
}

function toProductItem(
  product: Product,
  ingredients: ProductIngredient[],
  suppliesById: Map<string, RecipeSupply>,
): ProductItem {
  return {
    id: product.id,
    name: product.name,
    monthlyCapacity: product.monthlyCapacity,
    yieldQuantity: toYieldQuantity(product.yieldQuantity),
    variableCosts: null,
    variableCostsUnavailableCode: null,
    recipe: ingredients.map((ingredient) => ({
      supplyId: ingredient.supplyId,
      supplyName: suppliesById.get(ingredient.supplyId)?.name ?? "",
      quantity: toFormQuantity(ingredient.quantity),
      unit: ingredient.unit ?? "",
    })),
  };
}

// The catalog is loaded inside each request and passed to the pure cost engine.
// Nothing derived is stored: every reader computes the same number from the
// same source records, so a price change cannot leave a stale value behind.
async function loadCatalog(
  db: Db | Tx,
  userId: VerifiedUserId,
): Promise<CatalogSupply[]> {
  return db
    .select({
      id: supplies.id,
      kind: supplies.kind,
      purchasePrice: supplies.purchasePrice,
      purchaseQuantity: supplies.purchaseQuantity,
      purchaseUnit: supplies.purchaseUnit,
    })
    .from(supplies)
    .where(eq(supplies.userId, userId));
}

async function mapRecipeRows(
  db: Db | Tx,
  productId: string,
): Promise<ProductRecipeItem[]> {
  const rows = await db
    .select({
      ingredient: productIngredients,
      supplyName: supplies.name,
    })
    .from(productIngredients)
    .innerJoin(supplies, eq(productIngredients.supplyId, supplies.id))
    .where(eq(productIngredients.productId, productId))
    .orderBy(productIngredients.createdAt, productIngredients.id);

  return rows.map(({ ingredient, supplyName }) => ({
    supplyId: ingredient.supplyId,
    supplyName,
    quantity: toFormQuantity(ingredient.quantity),
    unit: ingredient.unit ?? "",
  }));
}

// Validates the recipe against the caller's catalog in one query. Foreign,
// missing and packaging ids all fail before the product is written.
async function resolveRecipeSupplies(
  userId: VerifiedUserId,
  recipe: readonly RecipeInput[],
  db: Db | Tx,
): Promise<Map<string, RecipeSupply>> {
  const ids = [...new Set(recipe.map((item) => item.supplyId))];

  const rows = await db
    .select({
      id: supplies.id,
      name: supplies.name,
      kind: supplies.kind,
      purchaseUnit: supplies.purchaseUnit,
    })
    .from(supplies)
    .where(and(eq(supplies.userId, userId), inArray(supplies.id, ids)));

  if (rows.length !== ids.length) {
    throw new AppError("SUPPLY_NOT_FOUND");
  }

  if (rows.some((row) => row.kind !== "supply")) {
    throw new AppError("SUPPLY_NOT_INGREDIENT");
  }

  return new Map(
    rows.map((row) => [
      row.id,
      {
        name: row.name,
        purchaseUnit: row.purchaseUnit,
      },
    ]),
  );
}

function invalidRecipeUnit(): never {
  throw new AppError("VALIDATION", {
    formErrors: [],
    fieldErrors: { recipe: [RECIPE_UNIT_FAMILY_MESSAGE] },
  });
}

// Keeps catalog units canonical and rejects mixing families (kg → L), units
// outside the catalog and supplies whose own unit is outside the catalog.
function resolveRecipeUnits(
  recipe: readonly RecipeInput[],
  suppliesById: Map<string, RecipeSupply>,
): ResolvedRecipeLine[] {
  return recipe.map((item) => {
    const supply = suppliesById.get(item.supplyId);

    if (!supply) {
      throw new AppError("SUPPLY_NOT_FOUND");
    }

    if (!isRecipeUnitAllowed(getSupplyUnitFamily(supply.purchaseUnit), item.unit)) {
      invalidRecipeUnit();
    }

    return { ...item, unit: getSupplyUnit(item.unit)!.value };
  });
}

export async function listProductsService(
  userId: VerifiedUserId,
  db: Db = getDrizzleClient(),
): Promise<ProductItem[]> {
  const productRows = await db
    .select({ product: products })
    .from(products)
    .innerJoin(businesses, eq(products.businessId, businesses.id))
    .where(and(eq(businesses.ownerUserId, userId), eq(products.isActive, true)))
    .orderBy(products.createdAt, products.id);

  if (productRows.length === 0) {
    return [];
  }

  const productIds = productRows.map(({ product }) => product.id);
  const ingredientRows = await db
    .select({
      ingredient: productIngredients,
      supplyName: supplies.name,
    })
    .from(productIngredients)
    .innerJoin(supplies, eq(productIngredients.supplyId, supplies.id))
    .where(inArray(productIngredients.productId, productIds))
    .orderBy(productIngredients.createdAt, productIngredients.id);

  const recipesByProduct = new Map<string, ProductRecipeItem[]>();

  for (const { ingredient, supplyName } of ingredientRows) {
    const recipe = recipesByProduct.get(ingredient.productId) ?? [];
    recipe.push({
      supplyId: ingredient.supplyId,
      supplyName,
      quantity: toFormQuantity(ingredient.quantity),
      unit: ingredient.unit ?? "",
    });
    recipesByProduct.set(ingredient.productId, recipe);
  }

  const catalog = await loadCatalog(db, userId);

  return productRows.map(({ product }) => {
    const item: ProductItem = {
      id: product.id,
      name: product.name,
      monthlyCapacity: product.monthlyCapacity,
      yieldQuantity: toYieldQuantity(product.yieldQuantity),
      recipe: recipesByProduct.get(product.id) ?? [],
      variableCosts: null,
      variableCostsUnavailableCode: null,
    };
    return { ...item, ...deriveProductVariableCosts(item, catalog) };
  });
}

export async function getProductService(
  userId: VerifiedUserId,
  productId: string,
  db: Db = getDrizzleClient(),
): Promise<ProductItem | null> {
  const [row] = await db
    .select({ product: products })
    .from(products)
    .innerJoin(businesses, eq(products.businessId, businesses.id))
    .where(
      and(
        eq(products.id, productId),
        eq(businesses.ownerUserId, userId),
        eq(products.isActive, true),
      ),
    )
    .limit(1);

  if (!row) {
    return null;
  }

  const item: ProductItem = {
    id: row.product.id,
    name: row.product.name,
    monthlyCapacity: row.product.monthlyCapacity,
    yieldQuantity: toYieldQuantity(row.product.yieldQuantity),
    variableCosts: null,
    variableCostsUnavailableCode: null,
    recipe: await mapRecipeRows(db, productId),
  };
  const catalog = await loadCatalog(db, userId);
  return { ...item, ...deriveProductVariableCosts(item, catalog) };
}

export async function createProductService(
  userId: VerifiedUserId,
  input: unknown,
  db: Db = getDrizzleClient(),
): Promise<ProductItem> {
  const data = saveProductInputSchema.parse(input);

  return db.transaction(async (tx) => {
    const suppliesById = await resolveRecipeSupplies(userId, data.recipe, tx);
    const recipe = resolveRecipeUnits(data.recipe, suppliesById);
    const business = await getOrCreateDefaultBusiness(tx, userId);

    const [product] = await tx
      .insert(products)
      .values({
        name: data.name,
        monthlyCapacity: data.monthlyCapacity,
        yieldQuantity: Number(data.yieldQuantity),
        businessId: business.id,
      })
      .returning();

    if (!product) {
      throw new AppError("INTERNAL", undefined, {
        cause: "createProductService: no product returned",
      });
    }

    const ingredients = await tx
      .insert(productIngredients)
      .values(
        recipe.map((item) => ({
          productId: product.id,
          supplyId: item.supplyId,
          quantity: item.quantity,
          unit: item.unit,
        })),
      )
      .returning();

    await recordChanges(tx, userId, {
      entityType: "Product",
      entityId: product.id,
      before: null,
      after: {
        name: product.name,
        monthlyCapacity: product.monthlyCapacity,
        yieldQuantity: product.yieldQuantity,
        recipe: ingredients.map((item) => ({
          supplyId: item.supplyId,
          quantity: item.quantity,
          unit: item.unit,
        })),
      },
      collections: recipeChangeCollection(product.id),
    });

    const item = toProductItem(product, ingredients, suppliesById);
    const catalog = await loadCatalog(tx, userId);
    return { ...item, ...deriveProductVariableCosts(item, catalog) };
  });
}

export async function updateProductService(
  userId: VerifiedUserId,
  productId: string,
  input: unknown,
  db: Db = getDrizzleClient(),
): Promise<ProductItem | null> {
  const data = saveProductInputSchema.parse(input);

  return db.transaction(async (tx) => {
    // Preserve the public not-found contract before inspecting recipe rows of
    // a product that might belong to another owner.
    const [existingProduct] = await tx
      .select({ product: products })
      .from(products)
      .innerJoin(businesses, eq(products.businessId, businesses.id))
      .where(
        and(
          eq(products.id, productId),
          eq(businesses.ownerUserId, userId),
          eq(products.isActive, true),
        ),
      )
      .limit(1);

    if (!existingProduct) {
      return null;
    }

    const [owned] = await tx
      .select({ id: products.id })
      .from(products)
      .innerJoin(businesses, eq(products.businessId, businesses.id))
      .where(
        and(
          eq(products.id, productId),
          eq(businesses.ownerUserId, userId),
          eq(products.isActive, true),
        ),
      )
      .for("update")
      .limit(1);

    if (!owned) {
      return null;
    }

    // Snapshot the recipe before rewriting it so the change log can diff by
    // business key; surrogate ids are reassigned on every save.
    const existingRecipe = await tx
      .select({
        supplyId: productIngredients.supplyId,
        quantity: productIngredients.quantity,
        unit: productIngredients.unit,
      })
      .from(productIngredients)
      .where(eq(productIngredients.productId, productId));

    const suppliesById = await resolveRecipeSupplies(userId, data.recipe, tx);
    const recipe = resolveRecipeUnits(data.recipe, suppliesById);

    const [product] = await tx
      .update(products)
      .set({
        name: data.name,
        monthlyCapacity: data.monthlyCapacity,
        yieldQuantity: Number(data.yieldQuantity),
        updatedAt: new Date(),
      })
      .where(eq(products.id, productId))
      .returning();

    if (!product) {
      throw new AppError("INTERNAL", undefined, {
        cause: "updateProductService: no product returned",
      });
    }

    await tx
      .delete(productIngredients)
      .where(eq(productIngredients.productId, productId));

    const ingredients = await tx
      .insert(productIngredients)
      .values(
        recipe.map((item) => ({
          productId: product.id,
          supplyId: item.supplyId,
          quantity: item.quantity,
          unit: item.unit,
        })),
      )
      .returning();

    const previousProduct = existingProduct.product;
    await recordChanges(tx, userId, {
      entityType: "Product",
      entityId: productId,
      before: {
        name: previousProduct.name,
        monthlyCapacity: previousProduct.monthlyCapacity,
        yieldQuantity: previousProduct.yieldQuantity,
        recipe: existingRecipe,
      },
      after: {
        name: product.name,
        monthlyCapacity: product.monthlyCapacity,
        yieldQuantity: product.yieldQuantity,
        recipe: ingredients.map((item) => ({
          supplyId: item.supplyId,
          quantity: item.quantity,
          unit: item.unit,
        })),
      },
      collections: recipeChangeCollection(productId),
    });

    const item = toProductItem(product, ingredients, suppliesById);
    const catalog = await loadCatalog(tx, userId);
    return { ...item, ...deriveProductVariableCosts(item, catalog) };
  });
}

// Used by the supply-in-use dialog: drop one ingredient from a recipe without
// making the user rewrite the whole product. It reuses the normal update path
// so unit resolution and cost computation stay in one place.
/** @throws AppError PRODUCT_NOT_FOUND | PRODUCT_RECIPE_NEEDS_INGREDIENT */
export async function removeSupplyFromProductService(
  userId: VerifiedUserId,
  productId: string,
  supplyId: string,
  db: Db = getDrizzleClient(),
): Promise<ProductItem | null> {
  const product = await getProductService(userId, productId, db);
  if (!product) return null;

  const recipe = product.recipe.filter((item) => item.supplyId !== supplyId);
  if (recipe.length === product.recipe.length) return null;
  if (recipe.length === 0) throw new AppError("PRODUCT_RECIPE_NEEDS_INGREDIENT");

  // Legacy rows may still have a null yield; the documented default is 1.
  return updateProductService(
    userId,
    productId,
    {
      name: product.name,
      monthlyCapacity: product.monthlyCapacity,
      yieldQuantity: product.yieldQuantity ?? "1",
      recipe,
    },
    db,
  );
}

// Soft delete: the product row stays with is_active = false (D32). Its recipe,
// presentations and packaging are removed in the same transaction (D35), so a
// supply used only by this product can be deleted afterwards.
export async function deleteProductService(
  userId: VerifiedUserId,
  productId: string,
  db: Db = getDrizzleClient(),
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [owned] = await tx
      .select({ product: products })
      .from(products)
      .innerJoin(businesses, eq(products.businessId, businesses.id))
      .where(
        and(
          eq(products.id, productId),
          eq(businesses.ownerUserId, userId),
          eq(products.isActive, true),
        ),
      )
      .limit(1);

    if (!owned) {
      return false;
    }

    const beforeRecipe = await tx
      .select({
        supplyId: productIngredients.supplyId,
        quantity: productIngredients.quantity,
        unit: productIngredients.unit,
      })
      .from(productIngredients)
      .where(eq(productIngredients.productId, productId));

    const presentationRows = await tx
      .select({ id: presentations.id })
      .from(presentations)
      .where(eq(presentations.productId, productId));

    if (presentationRows.length > 0) {
      await tx.delete(presentationPackaging).where(
        inArray(
          presentationPackaging.presentationId,
          presentationRows.map((row) => row.id),
        ),
      );
    }

    await tx.delete(presentations).where(eq(presentations.productId, productId));
    await tx
      .delete(productIngredients)
      .where(eq(productIngredients.productId, productId));

    await tx
      .update(products)
      .set({ isActive: false, updatedAt: new Date() })
      .where(eq(products.id, productId));

    const previousProduct = owned.product;
    await recordChanges(tx, userId, {
      entityType: "Product",
      entityId: productId,
      before: {
        name: previousProduct.name,
        monthlyCapacity: previousProduct.monthlyCapacity,
        yieldQuantity: previousProduct.yieldQuantity,
        recipe: beforeRecipe,
      },
      after: null,
      collections: recipeChangeCollection(productId),
    });

    return true;
  });
}
