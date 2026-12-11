import { describe, expect, it } from "vitest";

import { deriveVersionResults } from "./version-results";
import type { ReconstructedBusinessState } from "./reconstruct-business-state";

const state: ReconstructedBusinessState = {
  business: { defaultMarkupPercent: "30" },
  supplies: [
    {
      id: "harina",
      fields: {
        name: "Harina",
        kind: "supply",
        purchasePrice: "1000",
        purchaseQuantity: "1",
        purchaseUnit: "kg",
      },
    },
  ],
  products: [{ id: "pan", fields: { name: "Pan", yieldQuantity: "10" } }],
  presentations: [],
  periodCostLines: [],
  recipe: [{ productId: "pan", supplyId: "harina", quantity: "1", unit: "kg" }],
  packaging: [],
};

describe("deriveVersionResults", () => {
  it("derives unit cost and suggested price from the reconstructed inputs", () => {
    const [result] = deriveVersionResults(state);

    expect(result).toEqual(
      expect.objectContaining({
        productId: "pan",
        name: "Pan",
        unitCost: "100.00",
        suggestedPrice: "130",
        unavailableCode: null,
      }),
    );
  });

  it("reports an unavailable result instead of inventing a price without markup", () => {
    const withoutMarkup: ReconstructedBusinessState = {
      ...state,
      business: null,
      products: [{ id: "pan", fields: { name: "Pan", yieldQuantity: "10" } }],
    };

    const [result] = deriveVersionResults(withoutMarkup);
    expect(result.unitCost).toBe("100.00");
    expect(result.suggestedPrice).toBeNull();
  });

  it("keeps the product markup in versions saved before presentations existed", () => {
    const historical: ReconstructedBusinessState = {
      ...state,
      products: [
        {
          id: "pan",
          fields: { name: "Pan", yieldQuantity: "10", markupPercent: "50" },
        },
      ],
    };

    const [result] = deriveVersionResults(historical);
    expect(result.unitCost).toBe("100.00");
    expect(result.suggestedPrice).toBe("150");
  });

  it("prefers the presentation markup when the version has presentations", () => {
    const withPresentation: ReconstructedBusinessState = {
      ...state,
      products: [
        {
          id: "pan",
          fields: { name: "Pan", yieldQuantity: "10", markupPercent: "50" },
        },
      ],
      presentations: [
        {
          id: "pan-unit",
          fields: {
            productId: "pan",
            name: "Unidad",
            unitsPerPresentation: "1",
            markupPercent: "20",
          },
        },
      ],
    };

    const [result] = deriveVersionResults(withPresentation);
    expect(result.unitCost).toBe("100.00");
    expect(result.suggestedPrice).toBe("120");
  });
});
