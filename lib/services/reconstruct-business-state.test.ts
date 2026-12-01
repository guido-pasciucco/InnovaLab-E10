import { describe, expect, it } from "vitest";

import { applyChanges, type ReplayableChange } from "./reconstruct-business-state";

let sequence = 0;
function change(
  input: Omit<ReplayableChange, "sequence" | "schemaVersion"> & { schemaVersion?: number },
): ReplayableChange {
  return { sequence: ++sequence, schemaVersion: 1, ...input };
}

describe("applyChanges", () => {
  it("rebuilds an entity from creation and later field changes", () => {
    const state = applyChanges([
      change({
        entityType: "Supply",
        entityId: "supply-1",
        field: "name",
        before: null,
        after: "Harina",
      }),
      change({
        entityType: "Supply",
        entityId: "supply-1",
        field: "purchasePrice",
        before: "100",
        after: "150",
      }),
      change({
        entityType: "Business",
        entityId: "business-1",
        field: "defaultMarkupPercent",
        before: null,
        after: "30",
      }),
    ]);

    expect(state.supplies).toEqual([{ id: "supply-1", fields: { name: "Harina", purchasePrice: "150" } }]);
    expect(state.business).toEqual({ defaultMarkupPercent: "30" });
  });

  it("removes a deleted entity but keeps one whose optional field was cleared", () => {
    const state = applyChanges([
      change({ entityType: "Product", entityId: "p1", field: "name", before: null, after: "Torta" }),
      change({
        entityType: "Product",
        entityId: "p1",
        field: "markupPercent",
        before: "30",
        after: null,
      }),
      change({ entityType: "Product", entityId: "p2", field: "name", before: null, after: "Pan" }),
      change({ entityType: "Product", entityId: "p2", field: "name", before: "Pan", after: null }),
    ]);

    expect(state.products).toEqual([{ id: "p1", fields: { name: "Torta", markupPercent: null } }]);
  });

  it("rebuilds recipe and packaging lines keyed by their business ids", () => {
    const state = applyChanges([
      change({
        entityType: "ProductIngredient",
        entityId: "p1:harina",
        field: "quantity",
        before: null,
        after: "250",
      }),
      change({
        entityType: "ProductIngredient",
        entityId: "p1:harina",
        field: "unit",
        before: null,
        after: "g",
      }),
      change({
        entityType: "PresentationPackaging",
        entityId: "pres1:caja",
        field: "quantity",
        before: null,
        after: "1",
      }),
      change({
        entityType: "PresentationPackaging",
        entityId: "pres1:caja",
        field: "quantity",
        before: "1",
        after: null,
      }),
    ]);

    expect(state.recipe).toEqual([{ productId: "p1", supplyId: "harina", quantity: "250", unit: "g" }]);
    expect(state.packaging).toEqual([]);
  });

  it("keeps a collection line deleted after its later null field rows", () => {
    const state = applyChanges([
      change({
        entityType: "ProductIngredient",
        entityId: "p1:harina",
        field: "quantity",
        before: null,
        after: "250",
      }),
      change({
        entityType: "ProductIngredient",
        entityId: "p1:harina",
        field: "unit",
        before: null,
        after: "g",
      }),
      change({
        entityType: "ProductIngredient",
        entityId: "p1:harina",
        field: "quantity",
        before: "250",
        after: null,
      }),
      change({
        entityType: "ProductIngredient",
        entityId: "p1:harina",
        field: "unit",
        before: "g",
        after: null,
      }),
    ]);

    expect(state.recipe).toEqual([]);
  });

  it("rejects a payload shape it does not know how to interpret", () => {
    expect(() =>
      applyChanges([
        change({
          schemaVersion: 2,
          entityType: "Supply",
          entityId: "s1",
          field: "name",
          before: null,
          after: "Harina",
        }),
      ]),
    ).toThrow("Unsupported change schema version 2");
  });
});
