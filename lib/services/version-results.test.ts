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
});
