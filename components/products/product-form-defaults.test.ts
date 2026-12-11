import { describe, expect, it } from "vitest";

import type { ProductItem } from "@/lib/schemas/products/products";

import { DEFAULT_RECIPE_YIELD, toProductFormDefaults } from "./product-form-defaults";

function product(overrides: Partial<ProductItem> = {}): ProductItem {
  return {
    id: "product-1",
    name: "Alfajor de maicena",
    yieldQuantity: "24",
    recipe: [{ supplyId: "supply-1", quantity: "500", unit: "g" }],
    ...overrides,
  } as ProductItem;
}

describe("toProductFormDefaults", () => {
  it("starts a new product with a recipe yield of 1", () => {
    expect(DEFAULT_RECIPE_YIELD).toBe("1");
    expect(toProductFormDefaults(null)).toEqual({
      name: "",
      yieldQuantity: "1",
    });
  });

  it("keeps the saved yield of an existing product", () => {
    expect(toProductFormDefaults(product())).toEqual({
      name: "Alfajor de maicena",
      yieldQuantity: "24",
    });
  });

  it("leaves an existing product without saved yield empty", () => {
    const defaults = toProductFormDefaults(product({ yieldQuantity: null }));

    expect(defaults.yieldQuantity).toBe("");
  });
});
