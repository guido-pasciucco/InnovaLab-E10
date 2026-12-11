import { describe, expect, it } from "vitest";

import { buildSaleRows, type SaleRowProduct } from "./sale-rows";

function product(overrides: Partial<SaleRowProduct> = {}): SaleRowProduct {
  return {
    productId: "alfajor",
    productName: "Alfajor",
    variableUnavailableCode: null,
    presentations: [],
    ...overrides,
  };
}

describe("buildSaleRows", () => {
  it("turns each presentation into its own row and uses the presentation capacity", () => {
    const { rows, skipped } = buildSaleRows([
      product({
        presentations: [
          {
            id: "unit",
            name: "Unidad",
            capacity: 100,
            markupPercent: "50.00",
            variableUnit: "100",
          },
          {
            id: "box",
            name: "Caja x6",
            capacity: 50,
            markupPercent: null,
            variableUnit: "900",
          },
        ],
      }),
    ]);

    expect(skipped).toEqual([]);
    expect(rows).toEqual([
      {
        rowId: "unit",
        productId: "alfajor",
        presentationId: "unit",
        name: "Alfajor · Unidad",
        capacity: 100,
        ownMarkupPercent: "50.00",
        variableUnit: "100",
        variableUnavailableCode: null,
        editHref: "/products/alfajor/presentations",
      },
      {
        rowId: "box",
        productId: "alfajor",
        presentationId: "box",
        name: "Alfajor · Caja x6",
        capacity: 50,
        ownMarkupPercent: null,
        variableUnit: "900",
        variableUnavailableCode: null,
        editHref: "/products/alfajor/presentations",
      },
    ]);
  });

  // #340 agreed with @alelex10: skip and tell, never fail the read, because one
  // orphan product would take down every screen that reads this list.
  it("skips a product without presentations and reports it instead of throwing", () => {
    const { rows, skipped } = buildSaleRows([
      product({ presentations: [] }),
      product({
        productId: "factura",
        productName: "Factura",
        presentations: [
          { id: "unit", name: "Unidad", capacity: 10, markupPercent: null, variableUnit: "5" },
        ],
      }),
    ]);

    expect(rows.map((row) => row.name)).toEqual(["Factura · Unidad"]);
    expect(skipped).toEqual([
      {
        productId: "alfajor",
        productName: "Alfajor",
        notice:
          "El producto Alfajor no tiene presentaciones y no se incluyó en el cálculo. Agregale una presentación.",
      },
    ]);
  });

  it("keeps a presentation that has no capacity yet", () => {
    const { rows } = buildSaleRows([
      product({
        variableUnavailableCode: "MISSING_YIELD",
        presentations: [
          {
            id: "box",
            name: "Caja x6",
            capacity: null,
            markupPercent: null,
            variableUnit: null,
          },
        ],
      }),
    ]);

    expect(rows).toEqual([
      expect.objectContaining({
        rowId: "box",
        name: "Alfajor · Caja x6",
        capacity: null,
        variableUnit: null,
        variableUnavailableCode: "MISSING_YIELD",
      }),
    ]);
  });
});
