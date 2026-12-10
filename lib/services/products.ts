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
} from "@/lib/db/business/table";
import {
  savePresentationInputSchema,
  saveProductInputSchema,
} from "@/lib/db/business/validation";
import { getDrizzleClient, type Db } from "@/lib/db/client";
import { supplies } from "@/lib/db/supplies/table";
import { AppError } from "@/lib/errors/app-error";
import type {
  ProductItem,
  ProductRecipeItem,
} from "@/lib/schemas/products/products";
import {
  DEFAULT_PRESENTATION_NAME,
  DEFAULT_PRESENTATION_UNITS,
} from "@/lib/schemas/presentations/presentations";
import type { VerifiedUserId } from "@/lib/services/auth";
import { getOrCreateDefaultBusiness, type Tx } from "./calculations";
import { recordChanges, type CollectionChangeSpec } from "./change-log";
import {
  insertIngredientsTx,
  readRecipeLines,
  replaceIngredientsTx,
} from "./product-ingredients";
import { suppliesOwnedBy } from "./supply-ownership";

// Recipe rows are rewritten on every save, so their surrogate ids are not
// stable. The change log keys each line by the business key instead.
export function recipeChangeCollection(productId: string): Record<string, CollectionChangeSpec> {
  return {
    recipe: {
      entityType: "ProductIngredient",
      keyField: "supplyId",
      fields: ["quantity", "unit"],
      idPrefix: `${productId}:`,
    },
  };
}

// Packaging lines are keyed by supply within their presentation, like recipes.
export function packagingChangeCollection(
  presentationId: string,
): Record<string, CollectionChangeSpec> {
  return {
    packaging: {
      entityType: "PresentationPackaging",
      keyField: "supplyId",
      fields: ["quantity", "unit"],
      idPrefix: `${presentationId}:`,
    },
  };
}

// Product + recipe persistence for the catalog (#255). Owner scoping:
// products are reached through businesses.ownerUserId and recipe lines through
// the supply's business (suppliesOwnedBy). The service validates with the server gate from lib/db,
// never with the client form contract. It throws (ZodError, AppError); doors
// translate. No try/catch.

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
    .where(suppliesOwnedBy(userId));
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

export async function listProductsService(
  userId: VerifiedUserId,
  db: Db = getDrizzleClient(),
): Promise<ProductItem[]> {
  const productRows = await db
    .select({ product: products })
    .from(products)
    .innerJoin(businesses, eq(products.businessId, businesses.id))
    .where(eq(businesses.ownerUserId, userId))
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
  db: Db | Tx = getDrizzleClient(),
): Promise<ProductItem | null> {
  const [row] = await db
    .select({ product: products })
    .from(products)
    .innerJoin(businesses, eq(products.businessId, businesses.id))
    .where(
      and(
        eq(products.id, productId),
        eq(businesses.ownerUserId, userId),
      ),
    )
    .limit(1);

  if (!row) {
    return null;
  }

  const item: ProductItem = {
    id: row.product.id,
    name: row.product.name,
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
    const business = await getOrCreateDefaultBusiness(tx, userId);

    const [product] = await tx
      .insert(products)
      .values({
        name: data.name,
        yieldQuantity: Number(data.yieldQuantity),
        businessId: business.id,
      })
      .returning();

    if (!product) {
      throw new AppError("INTERNAL", undefined, {
        cause: "createProductService: no product returned",
      });
    }

    // Every product starts with one sellable presentation (#340). Capacity is
    // left NULL on purpose: the user loads it from Presentaciones, and a
    // missing capacity is shown as "Sin cargar", never assumed as 0.
    const defaultPresentation = savePresentationInputSchema.parse({
      name: DEFAULT_PRESENTATION_NAME,
      unitsPerPresentation: DEFAULT_PRESENTATION_UNITS,
      monthlyCapacity: null,
      packaging: [],
    });
    const [presentation] = await tx
      .insert(presentations)
      .values({
        productId: product.id,
        name: defaultPresentation.name,
        unitsPerPresentation: String(defaultPresentation.unitsPerPresentation),
        monthlyCapacity: defaultPresentation.monthlyCapacity,
      })
      .returning();

    if (!presentation) {
      throw new AppError("INTERNAL", undefined, {
        cause: "createProductService: no default presentation returned",
      });
    }

    await recordChanges(tx, userId, {
      businessId: business.id,
      entityType: "Presentation",
      entityId: presentation.id,
      before: null,
      after: {
        productId: product.id,
        name: presentation.name,
        unitsPerPresentation: presentation.unitsPerPresentation,
        monthlyCapacity: presentation.monthlyCapacity,
        packaging: [],
      },
      collections: packagingChangeCollection(presentation.id),
    });

    // A full save still works, but the product service only orchestrates: the
    // ingredient service validates and writes every line inside this transaction.
    if (data.recipe) {
      await insertIngredientsTx(tx, userId, product.id, data.recipe);
    }

    await recordChanges(tx, userId, {
      businessId: business.id,
      entityType: "Product",
      entityId: product.id,
      before: null,
      after: {
        name: product.name,
        yieldQuantity: product.yieldQuantity,
        recipe: await readRecipeLines(tx, product.id),
      },
      collections: recipeChangeCollection(product.id),
    });

    const item = await getProductService(userId, product.id, tx);
    if (!item) throw new AppError("INTERNAL", undefined, { cause: "product lost after insert" });
    return item;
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
        ),
      )
      .for("update")
      .limit(1);

    if (!owned) {
      return null;
    }

    // Snapshot the recipe before rewriting it so the change log can diff by
    // business key; surrogate ids are reassigned on every save.
    const existingRecipe = await readRecipeLines(tx, productId);


    const [product] = await tx
      .update(products)
      .set({
        name: data.name,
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

    // An absent recipe means a product-only edit: keep the existing lines.
    if (data.recipe !== undefined) {
      await replaceIngredientsTx(tx, userId, productId, data.recipe);
    }

    const previousProduct = existingProduct.product;
    await recordChanges(tx, userId, {
      businessId: previousProduct.businessId,
      entityType: "Product",
      entityId: productId,
      before: {
        name: previousProduct.name,
        yieldQuantity: previousProduct.yieldQuantity,
        recipe: existingRecipe,
      },
      after: {
        name: product.name,
        yieldQuantity: product.yieldQuantity,
        recipe: await readRecipeLines(tx, productId),
      },
      collections: recipeChangeCollection(productId),
    });

    return getProductService(userId, productId, tx);
  });
}

// Hard delete (D50): the product row goes, and its recipe, presentations and
// packaging cascade with it, so a supply used only by this product can be
// deleted afterwards. The change log keeps the history for saved versions.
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
      .select()
      .from(presentations)
      .where(eq(presentations.productId, productId));
    const packagingRows =
      presentationRows.length > 0
        ? await tx
            .select()
            .from(presentationPackaging)
            .where(
              inArray(
                presentationPackaging.presentationId,
                presentationRows.map((row) => row.id),
              ),
            )
        : [];

    // The recipe, the presentations and their packaging cascade with the row.
    await tx.delete(products).where(eq(products.id, productId));

    const previousProduct = owned.product;
    await recordChanges(tx, userId, {
      businessId: previousProduct.businessId,
      entityType: "Product",
      entityId: productId,
      before: {
        name: previousProduct.name,
        yieldQuantity: previousProduct.yieldQuantity,
        recipe: beforeRecipe,
      },
      after: null,
      collections: recipeChangeCollection(productId),
    });

    // The presentations go with the product; log each removal so a version
    // reconstructed after this point does not keep them as orphans.
    for (const presentation of presentationRows) {
      await recordChanges(tx, userId, {
        businessId: previousProduct.businessId,
        entityType: "Presentation",
        entityId: presentation.id,
        before: {
          productId,
          name: presentation.name,
          unitsPerPresentation: presentation.unitsPerPresentation,
          monthlyCapacity: presentation.monthlyCapacity,
          packaging: packagingRows
            .filter((line) => line.presentationId === presentation.id)
            .map((line) => ({
              supplyId: line.supplyId,
              quantity: line.quantity,
              unit: line.unit,
            })),
        },
        after: null,
        collections: packagingChangeCollection(presentation.id),
      });
    }

    return true;
  });
}
