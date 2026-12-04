import { z } from "zod";

import { productNameField } from "@/lib/schemas/calculator-setup/fields";
import type { CatalogSupply, CatalogVariableCostsAdapterErrorCode } from "@/lib/calc/adaptCatalogVariableCosts";
import type { VariableCostsErrorCode, VariableCostsSuccess } from "@/lib/calc/calculateVariableCosts";
import { recipeYieldField } from "../recipe-yield/fields";
import {
  getSupplyUnitBasis,
  getSupplyUnitFamily,
  isRecipeUnitAllowed,
  type SupplyUnitFamily,
} from "@/lib/schemas/supplies/units";
import {
  monthlyCapacityField,
  recipeQuantityField,
  recipeSupplyField,
  recipeUnitField,
  RECIPE_UNIT_FAMILY_MESSAGE,
} from "./fields";

// Form contract (client only): RHF validates with it before submitting. The
// server validates with lib/db/business/validation.ts; both contracts compose
// the same field rules from ./fields.ts (and productNameField).
//
// Scope of issue #240 was name + recipe; #269 added the monthly capacity as one
// more editable field. Purchase unit and unit cost still stay out of this story.
//
// The recipe only accepts supplies that are available in the current catalog:
// the form builds the schema with `createProductFormSchema(supplies)`, so
// packaging rows, deleted ids and units from another family are rejected
// before saving.

export const recipeItemSchema = z.object({
  supplyId: recipeSupplyField,
  quantity: recipeQuantityField,
  unit: recipeUnitField,
});

// Product-only form: the recipe is edited on its own screen, one line at a time.
export const productFormSchema = z.object({
  name: productNameField,
  monthlyCapacity: monthlyCapacityField,
  yieldQuantity: recipeYieldField,
});

const productFormObjectSchema = productFormSchema.extend({
  recipe: z
    .array(recipeItemSchema)
    .min(1, { error: "Agregá al menos un insumo a la receta." }),
});

// Image of the recipe selector: only insumos are ingredients, packaging never
// is. Filtering here (instead of in the page) keeps the regression covered by
// a pure unit test and gives the page a single mapping function.
//
// The default unit is the minimum unit of the supply's purchase unit (kg → g).
// Users can switch to any other catalog unit in the same family (for example
// g → kg) and the service converts for costing.
export function toRecipeSupplyOptions(
  supplies: readonly {
    id: string;
    name: string;
    kind: string;
    purchasePrice: string;
    purchaseQuantity: string;
    purchaseUnit: string;
  }[],
): RecipeSupplyOption[] {
  return supplies
    .filter((supply) => supply.kind === "supply")
    .map((supply) => ({
      id: supply.id,
      name: supply.name,
      family: getSupplyUnitFamily(supply.purchaseUnit),
      defaultUnit: getSupplyUnitBasis(supply.purchaseUnit)?.minimumUnit ?? "",
      purchasePrice: supply.purchasePrice,
      purchaseQuantity: supply.purchaseQuantity,
      purchaseUnit: supply.purchaseUnit,
    }));
}

// The form owns the catalog snapshot, so validation can reject ids that are no
// longer available (deleted, or packaging), detect duplicates, and keep each
// line inside the selected supply's unit family.
export function createProductFormSchema(
  supplies: readonly RecipeSupplyOption[],
) {
  const available = new Map(supplies.map((supply) => [supply.id, supply]));

  return productFormObjectSchema.superRefine((value, ctx) => {
    const seen = new Set<string>();

    value.recipe.forEach((item, index) => {
      // An empty select is already reported as required; do not add a
      // duplicate error on top of it.
      if (!item.supplyId) return;

      const supply = available.get(item.supplyId);

      if (!supply) {
        ctx.addIssue({
          code: "custom",
          message: "Ese insumo ya no está disponible en tu catálogo.",
          path: ["recipe", index, "supplyId"],
        });
        return;
      }

      if (seen.has(item.supplyId)) {
        ctx.addIssue({
          code: "custom",
          message: "Ese insumo ya está en la receta.",
          path: ["recipe", index, "supplyId"],
        });
      }

      seen.add(item.supplyId);

      // The unit rule already reports empty or overlong values.
      if (!item.unit || item.unit.length > 40) return;

      if (!isRecipeUnitAllowed(supply.family, item.unit)) {
        ctx.addIssue({
          code: "custom",
          message: RECIPE_UNIT_FAMILY_MESSAGE,
          path: ["recipe", index, "unit"],
        });
      }
    });
  });
}

// Single source of truth: types are inferred from the schema, no hand-written
// interface to keep in sync. The form type is the input side because the
// capacity travels as text while the user types; the server rule parses it.
export type ProductFormValues = z.input<typeof productFormSchema>;

// One ingredient line, checked against the catalog snapshot carried by the
// ingredient screen. The server repeats these rules in the ingredient service.
export function createIngredientFormSchema(supplies: readonly RecipeSupplyOption[]) {
  return recipeItemSchema.superRefine((item, ctx) => {
    const supply = supplies.find((candidate) => candidate.id === item.supplyId);

    if (!supply) {
      ctx.addIssue({
        code: "custom",
        message: "Ese insumo ya no está disponible en tu catálogo.",
        path: ["supplyId"],
      });
      return;
    }

    if (!isRecipeUnitAllowed(supply.family, item.unit)) {
      ctx.addIssue({
        code: "custom",
        message: RECIPE_UNIT_FAMILY_MESSAGE,
        path: ["unit"],
      });
    }
  });
}

export type IngredientFormValues = z.input<typeof recipeItemSchema>;

// Shape the client needs to list, edit and show a saved recipe. The supply
// name is a snapshot for the UI, filled by the service join.
export type ProductRecipeItem = {
  supplyId: string;
  supplyName: string;
  quantity: string;
  unit: string;
};

export type ProductItem = {
  id: string;
  name: string;
  monthlyCapacity: number | null;
  yieldQuantity: string | null;
  recipe: ProductRecipeItem[];
  variableCosts: VariableCostsSuccess | null;
  variableCostsUnavailableCode:
    | CatalogVariableCostsAdapterErrorCode
    | VariableCostsErrorCode
    | "UNSUPPORTED_RECIPE_UNIT"
    | "MISSING_YIELD"
    | null;
};

// Catalog snapshot for the form: the selector needs the unit family and the
// live cost preview needs the purchase price, quantity and unit.
export type RecipeSupplyOption = {
  id: string;
  name: string;
  family: SupplyUnitFamily | null;
  defaultUnit: string;
  purchasePrice: string;
  purchaseQuantity: string;
  purchaseUnit: string;
};

// The catalog snapshot is enough for both the live preview and the pure cost
// engine, without importing anything from the server.
export function toCatalogSupplies(options: readonly RecipeSupplyOption[]): CatalogSupply[] {
  return options.map((supply) => ({
    id: supply.id,
    kind: "supply",
    purchasePrice: supply.purchasePrice,
    purchaseQuantity: supply.purchaseQuantity,
    purchaseUnit: supply.purchaseUnit,
  }));
}
