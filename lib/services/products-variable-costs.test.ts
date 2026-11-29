import { describe, expect, it } from "vitest";

import type { CatalogSupply } from "@/lib/calc/adaptCatalogVariableCosts";
import { deriveProductVariableCosts } from "./products";

const supply: CatalogSupply = {
  id: "flour",
  kind: "supply",
  purchasePrice: "1",
  purchaseQuantity: "1",
  purchaseUnit: "g",
};

const recipe = {
  yieldQuantity: "1",
  recipe: [{ supplyId: "flour", supplyName: "Harina", quantity: "1", unit: "g" }],
};

function catalogSupply(id: string, purchaseUnit: string): CatalogSupply {
  return { ...supply, id, purchaseUnit };
}

describe("deriveProductVariableCosts", () => {
  it("returns an exact calculable result for a valid product, including a real zero cost", () => {
    const result = deriveProductVariableCosts(recipe, [{ ...supply, purchasePrice: "0" }]);

    expect(result).toMatchObject({
      variableCosts: { ingredientsCost: "0.00", unitCost: "0.00" },
      variableCostsUnavailableCode: null,
    });
  });

  it("keeps a periodic unit cost exact for the persistence boundary", () => {
    const result = deriveProductVariableCosts(
      { ...recipe, yieldQuantity: "3" },
      [supply],
    );

    expect(result).toMatchObject({
      variableCosts: {
        ingredientsCost: "1.00",
        unitCost: "0.33",
        exact: {
          ingredientsCost: { numerator: "1", denominator: "1" },
          unitCost: { numerator: "1", denominator: "3" },
        },
      },
      variableCostsUnavailableCode: null,
    });
  });

  it("keeps historical products without yield distinct from zero cost", () => {
    expect(deriveProductVariableCosts({ ...recipe, yieldQuantity: null }, [supply])).toEqual({
      variableCosts: null,
      variableCostsUnavailableCode: "MISSING_YIELD",
    });
  });

  it("returns a typed unavailable state for known incompatible catalog data", () => {
    expect(
      deriveProductVariableCosts(recipe, [{ ...supply, purchaseUnit: "legacy-unit" }]),
    ).toEqual({
      variableCosts: null,
      variableCostsUnavailableCode: "UNSUPPORTED_PURCHASE_UNIT",
    });
  });

  it("does not omit a missing ingredient from a mixed recipe", () => {
    expect(
      deriveProductVariableCosts(
        {
          ...recipe,
          recipe: [
            ...recipe.recipe,
            { supplyId: "missing", supplyName: "No existe", quantity: "1", unit: "g" },
          ],
        },
        [supply],
      ),
    ).toEqual({
      variableCosts: null,
      variableCostsUnavailableCode: "MISSING_INGREDIENT_SUPPLY",
    });
  });
  it("calculates unaffected products when another product has incompatible data", () => {
    const valid = deriveProductVariableCosts(recipe, [supply]);
    const incompatible = deriveProductVariableCosts(recipe, [
      { ...supply, purchaseUnit: "legacy-unit" },
    ]);

    expect(valid.variableCosts?.unitCost).toBe("1.00");
    expect(incompatible.variableCostsUnavailableCode).toBe("UNSUPPORTED_PURCHASE_UNIT");
  });

  it("ignores an unrelated incompatible catalog row", () => {
    expect(
      deriveProductVariableCosts(recipe, [
        supply,
        { ...supply, id: "legacy", purchaseUnit: "legacy-unit" },
      ]),
    ).toMatchObject({
      variableCosts: { unitCost: "1.00" },
      variableCostsUnavailableCode: null,
    });
  });

  it.each([
    ["mass", catalogSupply("mass", "kg"), "kg", "0.5", "0.50"],
    ["volume", catalogSupply("volume", "L"), "L", "0.5", "0.50"],
    ["length", catalogSupply("length", "m"), "cm", "50", "0.50"],
    ["count", catalogSupply("count", "docena"), "docena", "0.5", "0.50"],
  ])(
    "uses the persisted %s recipe unit and converts it exactly to the catalog minimum unit",
    (_family, catalogEntry, unit, quantity, expected) => {
      const result = deriveProductVariableCosts(
        {
          yieldQuantity: "1",
          recipe: [
            {
              supplyId: catalogEntry.id,
              supplyName: "Insumo",
              quantity,
              unit,
            },
          ],
        },
        [catalogEntry],
      );

      expect(result).toMatchObject({
        variableCosts: { ingredientsCost: expected, unitCost: expected },
        variableCostsUnavailableCode: null,
      });
    },
  );
  it("propagates unexpected malformed catalog values", () => {
    expect(() =>
      deriveProductVariableCosts(recipe, [{ ...supply, purchasePrice: null as unknown as string }]),
    ).toThrow(TypeError);
  });

  it("keeps presentation costs identical when deriving through the shared helper", () => {
    const flour: CatalogSupply = {
      id: "flour",
      kind: "supply",
      purchasePrice: "100.00",
      purchaseQuantity: "1",
      purchaseUnit: "kg",
    };
    const packaging: CatalogSupply = {
      id: "caja",
      kind: "packaging",
      purchasePrice: "50.00",
      purchaseQuantity: "1",
      purchaseUnit: "unidad",
    };
    const result = deriveProductVariableCosts(
      {
        yieldQuantity: "2",
        recipe: [{ supplyId: "flour", supplyName: "Harina", quantity: "500", unit: "g" }],
      },
      [flour, packaging],
      [
        {
          id: "p",
          name: "Caja",
          unitsPerPresentation: "6",
          packaging: [{ supplyId: "caja", quantity: "2", unit: "docena" }],
        },
      ],
    );

    expect(result.variableCostsUnavailableCode).toBeNull();
    expect(result.variableCosts).toMatchObject({
      ingredientsCost: "50.00",
      unitCost: "25.00",
      presentations: [
        { totalCost: "1350.00", packaging: [{ supplyId: "caja", quantity: "24", unit: "unidad" }] },
      ],
    });
  });
});
