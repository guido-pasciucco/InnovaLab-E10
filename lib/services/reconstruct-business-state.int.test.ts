import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { eq } from "drizzle-orm";

import { businesses } from "@/lib/db/business/table";
import { getDrizzleClient, type Db } from "@/lib/db/client";

import { createUser, deleteUser, type CreatedUser } from "../../tests/support/factories/user";
import { loadTestEnv } from "../../tests/support/test-env";
import { addPeriodCostLineService } from "./business-cost";
import { createPresentationService } from "./presentations";
import { saveDefaultMarkupPercentService } from "./pricing";
import { createProductService, deleteProductService } from "./products";
import {
  currentBusinessSequence,
  reconstructBusinessState,
} from "./reconstruct-business-state";
import { createSupplyService } from "./supplies";

let db: Db;
const users: CreatedUser[] = [];

beforeAll(() => {
  process.env.DATABASE_URL = loadTestEnv().DATABASE_URL;
  globalThis.__drizzleClient = undefined;
  db = getDrizzleClient();
});

afterAll(async () => {
  try {
    if (db) await db.$client.end();
  } finally {
    globalThis.__drizzleClient = undefined;
  }
});

afterEach(async () => {
  const results = await Promise.allSettled(users.map((user) => deleteUser(user.id)));
  users.length = 0;
  const failures = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
  if (failures.length > 0) throw new AggregateError(failures.map((f) => f.reason));
});

async function makeUser() {
  const user = await createUser();
  users.push(user);
  return user;
}

describe("reconstructBusinessState", () => {
  it("rebuilds the entered state up to a sequence marker", async () => {
    const user = await makeUser();
    const supply = await createSupplyService(
      user.id,
      {
        kind: "supply",
        name: "Harina 000",
        purchasePrice: "18750.00",
        purchaseQuantity: "25",
        purchaseUnit: "kg",
      },
      db,
    );
    const box = await createSupplyService(
      user.id,
      {
        kind: "packaging",
        name: "Caja",
        purchasePrice: "5000.00",
        purchaseQuantity: "50",
        purchaseUnit: "unidad",
      },
      db,
    );
    const product = await createProductService(
      user.id,
      {
        name: "Alfajor",
        yieldQuantity: "12",
        recipe: [{ supplyId: supply.id, quantity: "250", unit: "g" }],
      },
      db,
    );
    await createPresentationService(user.id, product.id, {
      name: "Caja x6",
      unitsPerPresentation: "6",
      packaging: [{ supplyId: box.id, quantity: "1", unit: "unidad" }],
    }, db);
    await addPeriodCostLineService(user.id, { period: "2026-11", concept: "Alquiler", amountPeriod: "120000.00" }, db);
    await saveDefaultMarkupPercentService(user.id, { defaultMarkupPercent: "30" }, db);

    const [business] = await db
      .select({ id: businesses.id })
      .from(businesses)
      .where(eq(businesses.ownerUserId, user.id))
      .limit(1);
    const marker = await currentBusinessSequence(db, user.id, business.id);
    const state = await reconstructBusinessState(db, user.id, business.id, marker);

    expect(state.business).toEqual(expect.objectContaining({ defaultMarkupPercent: "30" }));
    expect(state.supplies.map((row) => row.fields.name)).toContain("Harina 000");
    expect(state.products.map((row) => row.fields.name)).toContain("Alfajor");
    expect(state.periodCostLines.map((row) => row.fields.concept)).toContain("Alquiler");
    expect(state.recipe).toEqual([
      expect.objectContaining({ productId: product.id, supplyId: supply.id, quantity: "250" }),
    ]);
    expect(state.packaging).toEqual([
      expect.objectContaining({ quantity: "1", unit: "unidad" }),
    ]);
  });

  it("drops the presentations and packaging of a deleted product", async () => {
    const user = await makeUser();
    const box = await createSupplyService(
      user.id,
      {
        kind: "packaging",
        name: "Caja",
        purchasePrice: "5000.00",
        purchaseQuantity: "50",
        purchaseUnit: "unidad",
      },
      db,
    );
    const product = await createProductService(
      user.id,
      { name: "Alfajor", yieldQuantity: "12", recipe: [] },
      db,
    );
    await createPresentationService(user.id, product.id, {
      name: "Caja x6",
      unitsPerPresentation: "6",
      packaging: [{ supplyId: box.id, quantity: "1", unit: "unidad" }],
    }, db);

    expect(await deleteProductService(user.id, product.id, db)).toBe(true);

    const [business] = await db
      .select({ id: businesses.id })
      .from(businesses)
      .where(eq(businesses.ownerUserId, user.id))
      .limit(1);
    const marker = await currentBusinessSequence(db, user.id, business.id);
    const state = await reconstructBusinessState(db, user.id, business.id, marker);

    expect(state.products).toEqual([]);
    expect(state.presentations).toEqual([]);
    expect(state.packaging).toEqual([]);
  });

  it("returns the empty baseline before the first change", async () => {
    const user = await makeUser();
    const [business] = await db
      .select({ id: businesses.id })
      .from(businesses)
      .where(eq(businesses.ownerUserId, user.id))
      .limit(1);
    const [created] = await db
      .insert(businesses)
      .values({ name: "Otro", ownerUserId: user.id })
      .returning({ id: businesses.id });

    expect(await currentBusinessSequence(db, user.id, created.id)).toBe(0);
    expect(await reconstructBusinessState(db, user.id, business?.id ?? created.id, 0)).toEqual({
      business: null,
      supplies: [],
      products: [],
      presentations: [],
      periodCostLines: [],
      recipe: [],
      packaging: [],
    });
  });
});
