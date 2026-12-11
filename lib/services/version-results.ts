import type { CatalogPresentation, CatalogSupply } from "@/lib/calc/adaptCatalogVariableCosts";
import { deriveProductCosts } from "@/lib/calc/deriveProductCosts";
import { suggestPrice } from "@/lib/calc/suggestPrice";

import type { ReconstructedBusinessState } from "./reconstruct-business-state";

/**
 * Results are not stored in a version: they are derived from the reconstructed
 * inputs with the calculation logic that is current when the version is read.
 * A later formula change therefore changes the displayed result, by decision.
 */

export type VersionProductResult = {
  productId: string;
  name: string;
  unitCost: string | null;
  suggestedPrice: string | null;
  unavailableCode: string | null;
};

function asText(value: unknown) {
  return value === null || value === undefined ? "" : String(value);
}

export function deriveVersionResults(
  state: ReconstructedBusinessState,
): VersionProductResult[] {
  const catalog: CatalogSupply[] = state.supplies.map((supply) => ({
    id: supply.id,
    kind: asText(supply.fields.kind) === "packaging" ? "packaging" : "supply",
    purchasePrice: asText(supply.fields.purchasePrice),
    purchaseQuantity: asText(supply.fields.purchaseQuantity),
    purchaseUnit: asText(supply.fields.purchaseUnit),
  }));
  const defaultMarkup = asText(state.business?.defaultMarkupPercent);

  return state.products.map((product) => {
    const recipe = state.recipe
      .filter((line) => line.productId === product.id)
      .map((line) => ({
        supplyId: line.supplyId,
        quantity: asText(line.quantity),
        unit: asText(line.unit),
      }));
    const presentations: CatalogPresentation[] = state.presentations
      .filter((presentation) => asText(presentation.fields.productId) === product.id)
      .map((presentation) => ({
        id: presentation.id,
        name: asText(presentation.fields.name),
        unitsPerPresentation: asText(presentation.fields.unitsPerPresentation),
        packaging: state.packaging
          .filter((line) => line.presentationId === presentation.id)
          .map((line) => ({
            supplyId: line.supplyId,
            quantity: asText(line.quantity),
            unit: asText(line.unit),
          })),
      }));

    const derived = deriveProductCosts(
      {
        yieldQuantity: asText(product.fields.yieldQuantity) || null,
        recipe,
      },
      catalog,
      presentations,
    );
    // The own markup lives on the presentation (#340), so the first one of the
    // product is the one the pricing row would read. Versions saved before that
    // change have no presentations: replaying them with the product markup keeps
    // the price the user saw at the time (QA396-03).
    const productPresentations = state.presentations.filter(
      (presentation) => asText(presentation.fields.productId) === product.id,
    );
    const markup =
      productPresentations.length === 0
        ? asText(product.fields.markupPercent) || defaultMarkup
        : asText(productPresentations[0]?.fields.markupPercent) || defaultMarkup;
    const priced = derived.costs ? suggestPrice(derived.costs.unitCost, markup) : null;

    return {
      productId: product.id,
      name: asText(product.fields.name) || "Producto",
      unitCost: derived.costs?.unitCost ?? null,
      suggestedPrice: priced?.ok ? priced.suggestedPrice : null,
      unavailableCode: derived.unavailableCode,
    };
  });
}
