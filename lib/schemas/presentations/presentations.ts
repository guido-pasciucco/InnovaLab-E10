import { z } from "zod";

import {
  getSupplyUnitBasis,
  getSupplyUnitFamily,
  isRecipeUnitAllowed,
  type SupplyUnitFamily,
} from "@/lib/schemas/supplies/units";
import {
  PACKAGING_DUPLICATE_MESSAGE,
  PACKAGING_UNIT_FAMILY_MESSAGE,
  monthlyCapacityField,
  packagingSupplyField,
  presentationNameField,
  recipeQuantityField,
  recipeUnitField,
} from "@/lib/schemas/products/fields";
import type { ProductItem } from "@/lib/schemas/products/products";

// Form contract for a product presentation (P12, #298). The server validates
// with lib/db/business/validation.ts; both compose the rules of
// lib/schemas/products/fields.ts. Units stay a string here because the input
// is a text field; the server rule turns it into a whole number.

export const PRESENTATION_UNITS_FORM_MESSAGE =
  "Ingresá un número entero de unidades, mayor que 0.";

// Every product is created with this presentation so it can be sold and costed
// from day one (#340). Its capacity starts empty and is loaded here, never in
// the product form.
export const DEFAULT_PRESENTATION_NAME = "Unidad";
export const DEFAULT_PRESENTATION_UNITS = "1";

export const presentationPackagingFormSchema = z.object({
  supplyId: packagingSupplyField,
  quantity: recipeQuantityField,
  unit: recipeUnitField,
});

export type PackagingOption = {
  id: string;
  name: string;
  family: SupplyUnitFamily | null;
  defaultUnit: string;
};

// Builds the form schema against the current packaging catalog, so a deleted
// packaging or a unit of another family fails before saving.
export function createPresentationFormSchema(options: readonly PackagingOption[]) {
  const byId = new Map(options.map((option) => [option.id, option]));

  return z
    .object({
      name: presentationNameField,
      unitsPerPresentation: z
        .string({ error: PRESENTATION_UNITS_FORM_MESSAGE })
        .trim()
        .regex(/^[1-9]\d{0,5}$/, { error: PRESENTATION_UNITS_FORM_MESSAGE }),
      monthlyCapacity: monthlyCapacityField,
      packaging: z.array(presentationPackagingFormSchema),
    })
    .superRefine((value, ctx) => {
      const seen = new Set<string>();

      value.packaging.forEach((item, index) => {
        const option = byId.get(item.supplyId);
        if (!option) {
          ctx.addIssue({
            code: "custom",
            message: "Elegí un packaging de tu catálogo.",
            path: ["packaging", index, "supplyId"],
          });
        } else if (!isRecipeUnitAllowed(option.family, item.unit)) {
          ctx.addIssue({
            code: "custom",
            message: PACKAGING_UNIT_FAMILY_MESSAGE,
            path: ["packaging", index, "unit"],
          });
        }

        if (seen.has(item.supplyId)) {
          ctx.addIssue({
            code: "custom",
            message: PACKAGING_DUPLICATE_MESSAGE,
            path: ["packaging", index, "supplyId"],
          });
        }
        seen.add(item.supplyId);
      });
    });
}

export type PresentationFormValues = z.input<ReturnType<typeof createPresentationFormSchema>>;

// Only packaging rows can go in a presentation; insumos belong to the recipe.
export function toPackagingOptions(
  supplies: readonly {
    id: string;
    name: string;
    kind: string;
    purchaseUnit: string;
  }[],
): PackagingOption[] {
  return supplies
    .filter((supply) => supply.kind === "packaging")
    .map((supply) => ({
      id: supply.id,
      name: supply.name,
      family: getSupplyUnitFamily(supply.purchaseUnit),
      defaultUnit: getSupplyUnitBasis(supply.purchaseUnit)?.minimumUnit ?? "",
    }));
}

export type PresentationPackagingItem = {
  supplyId: string;
  supplyName: string;
  quantity: string;
  unit: string;
};

export type PresentationItem = {
  id: string;
  name: string;
  unitsPerPresentation: string;
  monthlyCapacity: number | null;
  packaging: PresentationPackagingItem[];
};

// What the products list needs to show and filter the presentations column:
// names, the total in base units (capacity × units per presentation) and how
// many presentations still have no capacity loaded. `totalUnits` is null when
// no presentation has a capacity, and the count lets the UI say "partial".
export type PresentationSummary = {
  names: string[];
  totalUnits: string | null;
  missingCapacityCount: number;
};

export type PresentationSummaries = Record<string, PresentationSummary>;

// Everything the P12 view needs: the product with its live cost (presentations
// included) and the packaging lines whose catalog price is still zero.
export type ProductPresentationsView = {
  product: ProductItem;
  presentations: PresentationItem[];
  packagingWithoutPrice: string[];
};
