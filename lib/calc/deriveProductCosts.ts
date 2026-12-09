import {
  adaptCatalogVariableCosts,
  type CatalogPresentation,
  type CatalogSupply,
  type CatalogVariableCostsAdapterErrorCode,
} from "./adaptCatalogVariableCosts";
import {
  calculateVariableCosts,
  type VariableCostsErrorCode,
  type VariableCostsSuccess,
} from "./calculateVariableCosts";
import { convertRecipeQuantityToMinimumUnits } from "./recipeUnits";
import { getSupplyUnit } from "@/lib/schemas/supplies/units";

// Single derivation of a product's current variable cost. The server service
// and the live preview in the product form both call this function, so the
// amount shown while typing is the same amount the server derives on read.

export type RecipeLineForCost = {
  supplyId: string;
  quantity: string;
  unit: string;
};

export type ProductCostsDerivation = {
  costs: VariableCostsSuccess | null;
  unavailableCode:
    | CatalogVariableCostsAdapterErrorCode
    | VariableCostsErrorCode
    | "UNSUPPORTED_RECIPE_UNIT"
    | "MISSING_YIELD"
    | null;
};

export function deriveProductCosts(
  product: {
    yieldQuantity: string | null;
    recipe: readonly RecipeLineForCost[];
  },
  catalog: readonly CatalogSupply[],
  presentations: readonly CatalogPresentation[] = [],
): ProductCostsDerivation {
  if (product.yieldQuantity === null) {
    return { costs: null, unavailableCode: "MISSING_YIELD" };
  }
  if (product.recipe.length === 0) {
    return { costs: null, unavailableCode: null };
  }

  const catalogById = new Map(catalog.map((supply) => [supply.id, supply]));
  const normalizedRecipe = product.recipe.map((ingredient) => {
    const supply = catalogById.get(ingredient.supplyId);
    if (!supply) return ingredient;

    const quantity = convertRecipeQuantityToMinimumUnits(ingredient.quantity, ingredient.unit);
    if (quantity === null) return null;

    // The converted quantity is in the minimum unit of the line's catalog unit.
    return { ...ingredient, quantity, unit: getSupplyUnit(ingredient.unit)!.minimumUnit };
  });

  if (normalizedRecipe.some((ingredient) => ingredient === null)) {
    return { costs: null, unavailableCode: "UNSUPPORTED_RECIPE_UNIT" };
  }

  const recipeForCost = normalizedRecipe as RecipeLineForCost[];

  // Packaging lines are converted to the packaging's minimum unit, exactly like
  // recipe lines (2 docenas → 24 unidades).
  const presentationsForCost = presentations.map((presentation) => ({
    ...presentation,
    packaging: (presentation.packaging ?? []).map((line) => {
      const supply = catalogById.get(line.supplyId);
      if (!supply) return line;

      const quantity = convertRecipeQuantityToMinimumUnits(line.quantity, line.unit);
      if (quantity === null) return null;

      return { ...line, quantity, unit: getSupplyUnit(line.unit)!.minimumUnit };
    }),
  }));

  if (
    presentationsForCost.some((presentation) =>
      presentation.packaging.some((line) => line === null),
    )
  ) {
    return { costs: null, unavailableCode: "UNSUPPORTED_RECIPE_UNIT" };
  }

  const usedSupplyIds = new Set([
    ...product.recipe.map((ingredient) => ingredient.supplyId),
    ...presentations.flatMap((presentation) =>
      (presentation.packaging ?? []).map((line) => line.supplyId),
    ),
  ]);

  const adapted = adaptCatalogVariableCosts({
    catalog: [...usedSupplyIds].flatMap((supplyId) => {
      const supply = catalogById.get(supplyId);
      return supply ? [supply] : [];
    }),
    recipe: {
      yieldQuantity: product.yieldQuantity,
      ingredients: recipeForCost.map((ingredient) => ({
        supplyId: ingredient.supplyId,
        quantity: ingredient.quantity,
        unit: ingredient.unit,
      })),
    },
    presentations: presentationsForCost as CatalogPresentation[],
  });

  if (!adapted.ok) {
    return { costs: null, unavailableCode: adapted.code };
  }

  const result = calculateVariableCosts(adapted.input);
  return result.ok
    ? { costs: result, unavailableCode: null }
    : { costs: null, unavailableCode: result.code };
}
