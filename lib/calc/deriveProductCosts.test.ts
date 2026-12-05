import { describe, expect, it } from "vitest";

import type { CatalogSupply } from "./adaptCatalogVariableCosts";
import { deriveProductCosts } from "./deriveProductCosts";

const supply: CatalogSupply = {
  id: "harina",
  kind: "supply",
  purchasePrice: "100.00",
  purchaseQuantity: "1",
  purchaseUnit: "kg",
};

describe("deriveProductCosts", () => {
  it("uses the catalog purchase price and the draft recipe to derive the unit cost", () => {
    const result = deriveProductCosts(
      { yieldQuantity: "2", recipe: [{ supplyId: "harina", quantity: "500", unit: "g" }] },
      [supply],
    );

    expect(result).toMatchObject({
      costs: { ok: true, ingredientsCost: "50.00", unitCost: "25.00" },
      unavailableCode: null,
    });
  });

  it("normalizes catalog units the cost engine does not support", () => {
    const result = deriveProductCosts(
      { yieldQuantity: "2", recipe: [{ supplyId: "huevos", quantity: "2", unit: "docena" }] },
      [{ ...supply, id: "huevos", purchaseUnit: "unidad", purchasePrice: "12.00" }],
    );

    expect(result).toMatchObject({
      costs: { ok: true, ingredientsCost: "288.00", unitCost: "144.00" },
      unavailableCode: null,
    });
  });

  it("reports MISSING_YIELD when the draft yield is empty", () => {
    const result = deriveProductCosts(
      { yieldQuantity: null, recipe: [{ supplyId: "harina", quantity: "500", unit: "g" }] },
      [supply],
    );

    expect(result).toEqual({ costs: null, unavailableCode: "MISSING_YIELD" });
  });

  it("reports UNSUPPORTED_RECIPE_UNIT for a unit outside the catalog", () => {
    const result = deriveProductCosts(
      { yieldQuantity: "2", recipe: [{ supplyId: "harina", quantity: "1", unit: "bolsa" }] },
      [supply],
    );

    expect(result).toEqual({ costs: null, unavailableCode: "UNSUPPORTED_RECIPE_UNIT" });
  });

  it("returns a null result without an error code for an empty draft recipe", () => {
    expect(deriveProductCosts({ yieldQuantity: "2", recipe: [] }, [supply])).toEqual({
      costs: null,
      unavailableCode: null,
    });
  });

  it("normalizes presentation packaging with the same rules as recipe lines", () => {
    const packagingSupply: CatalogSupply = {
      id: "caja",
      kind: "packaging",
      purchasePrice: "50.00",
      purchaseQuantity: "1",
      purchaseUnit: "unidad",
    };
    const result = deriveProductCosts(
      { yieldQuantity: "2", recipe: [{ supplyId: "harina", quantity: "500", unit: "g" }] },
      [supply, packagingSupply],
      [
        {
          id: "p",
          name: "Caja",
          unitsPerPresentation: "6",
          packaging: [{ supplyId: "caja", quantity: "2", unit: "docena" }],
        },
      ],
    );

    expect(result.unavailableCode).toBeNull();
    expect(result.costs).toMatchObject({
      ingredientsCost: "50.00",
      unitCost: "25.00",
      presentations: [
        {
          totalCost: "1350.00",
          packaging: [{ supplyId: "caja", quantity: "24", unit: "unidad", cost: "1200.00" }],
        },
      ],
    });
  });
});
