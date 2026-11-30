import { describe, expect, it } from "vitest";

import { buildChangeRows } from "./change-log-diff";

const changeSetId = "00000000-0000-4000-8000-000000000001";
const userId = "00000000-0000-4000-8000-000000000002";
const businessId = "00000000-0000-4000-8000-000000000005";
const productId = "00000000-0000-4000-8000-000000000003";
const flourId = "00000000-0000-4000-8000-000000000004";

const base = {
  changeSetId,
  userId,
  businessId,
  entityType: "Supply",
  entityId: "supply-1",
  actorId: null,
  reason: null,
  requestId: null,
};

describe("buildChangeRows", () => {
  it("returns no rows when no field changed", () => {
    const rows = buildChangeRows({
      ...base,
      before: { name: "Harina", purchasePrice: "1200" },
      after: { name: "Harina", purchasePrice: "1200.0" },
    });

    expect(rows).toEqual([]);
  });

  it("returns one row with before and after when a single field changed", () => {
    const rows = buildChangeRows({
      ...base,
      before: { name: "Harina", purchasePrice: "1200" },
      after: { name: "Harina", purchasePrice: "1500" },
    });

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      entityType: "Supply",
      entityId: "supply-1",
      field: "purchasePrice",
      before: "1200",
      after: "1500",
      changeSetId,
      schemaVersion: 1,
    });
  });

  it("returns one row per changed field with the same change set id", () => {
    const rows = buildChangeRows({
      ...base,
      before: { name: "Harina", purchasePrice: "1200", unit: "kg" },
      after: { name: "Harina integral", purchasePrice: "1500", unit: "kg" },
    });

    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.field)).toEqual(["name", "purchasePrice"]);
    expect(new Set(rows.map((row) => row.changeSetId))).toEqual(new Set([changeSetId]));
  });

  it("uses null as before for every field on creation", () => {
    const rows = buildChangeRows({
      ...base,
      before: null,
      after: { name: "Harina", purchasePrice: "1200" },
    });

    expect(rows).toHaveLength(2);
    expect(rows.every((row) => row.before === null)).toBe(true);
  });

  it("uses null as after for every field on deletion", () => {
    const rows = buildChangeRows({
      ...base,
      before: { name: "Harina", purchasePrice: "1200" },
      after: null,
    });

    expect(rows).toHaveLength(2);
    expect(rows.every((row) => row.after === null)).toBe(true);
  });

  it("excludes derived and internal fields", () => {
    const rows = buildChangeRows({
      ...base,
      before: { name: "Harina", variableCost: "10", updatedAt: "a" },
      after: { name: "Harina", variableCost: "20", updatedAt: "b" },
      excludeFields: ["variableCost", "updatedAt"],
    });

    expect(rows).toEqual([]);
  });

  it("logs recipe lines individually keyed by product and supply", () => {
    const rows = buildChangeRows({
      ...base,
      entityType: "Product",
      entityId: productId,
      before: {
        name: "Torta",
        recipe: [{ supplyId: flourId, quantity: "500", unit: "g" }],
      },
      after: {
        name: "Torta",
        recipe: [{ supplyId: flourId, quantity: "600", unit: "kg" }],
      },
      collections: {
        recipe: {
          entityType: "ProductIngredient",
          keyField: "supplyId",
          fields: ["quantity", "unit"],
          idPrefix: `${productId}:`,
        },
      },
    });

    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.field)).toEqual(["quantity", "unit"]);
    expect(rows.every((row) => row.entityType === "ProductIngredient")).toBe(true);
    expect(rows.every((row) => row.entityId === `${productId}:${flourId}`)).toBe(true);
    expect(rows.find((row) => row.field === "quantity")).toMatchObject({
      before: "500",
      after: "600",
    });
  });

  it("logs added and removed recipe lines without inventing row ids", () => {
    const collection = {
      recipe: {
        entityType: "ProductIngredient",
        keyField: "supplyId",
        fields: ["quantity", "unit"],
        idPrefix: `${productId}:`,
      },
    };

    const added = buildChangeRows({
      ...base,
      entityType: "Product",
      entityId: productId,
      before: { recipe: [] },
      after: { recipe: [{ supplyId: flourId, quantity: "500", unit: "g" }] },
      collections: collection,
    });
    const removed = buildChangeRows({
      ...base,
      entityType: "Product",
      entityId: productId,
      before: { recipe: [{ supplyId: flourId, quantity: "500", unit: "g" }] },
      after: { recipe: [] },
      collections: collection,
    });

    expect(added).toHaveLength(2);
    expect(added.every((row) => row.before === null)).toBe(true);
    expect(removed).toHaveLength(2);
    expect(removed.every((row) => row.after === null)).toBe(true);
    expect(new Set([...added, ...removed].map((row) => row.entityId))).toEqual(
      new Set([`${productId}:${flourId}`]),
    );
  });
});
