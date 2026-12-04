import { randomUUID } from "node:crypto";

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { eq } from "drizzle-orm";

import { businesses } from "@/lib/db/business/table";
import { changes } from "@/lib/db/changes/table";
import { getDrizzleClient, type Db } from "@/lib/db/client";

import { createUser, deleteUser, type CreatedUser } from "../../tests/support/factories/user";
import { loadTestEnv } from "../../tests/support/test-env";
import { recordChanges } from "./change-log";
import { addProductIngredientService } from "./product-ingredients";
import { createProductService } from "./products";
import { createSupplyService } from "./supplies";

// Regression probes from the independent verification of T1: owner scoping
// across two users and sequence ordering across two businesses.

const supplyInput = {
  kind: "supply",
  name: "Harina 000",
  purchasePrice: "18750.00",
  purchaseQuantity: "25",
  purchaseUnit: "kg",
} as const;

let db: Db;
const users: CreatedUser[] = [];

beforeAll(() => {
  process.env.DATABASE_URL = loadTestEnv().DATABASE_URL;
  globalThis.__drizzleClient = undefined;
  db = getDrizzleClient();
});

afterAll(async () => {
  if (db) await db.$client.end();
  globalThis.__drizzleClient = undefined;
});

afterEach(async () => {
  const results = await Promise.allSettled(users.map((user) => deleteUser(user.id)));
  users.length = 0;
  const failures = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
  if (failures.length) throw new AggregateError(failures.map((f) => f.reason), "cleanup failed");
});

async function makeUser() {
  const user = await createUser();
  users.push(user);
  return user;
}

async function defaultBusinessId(userId: string): Promise<string> {
  const [row] = await db
    .select({ id: businesses.id })
    .from(businesses)
    .where(eq(businesses.ownerUserId, userId))
    .limit(1);
  if (!row) throw new Error("default business missing");
  return row.id;
}

describe("T1 verifier probes", () => {
  it("stamps supply, product and recipe changes with the owner's business", async () => {
    const ownerA = await makeUser();
    const ownerB = await makeUser();
    const supplyA = await createSupplyService(ownerA.id, supplyInput, db);
    const supplyB = await createSupplyService(ownerB.id, { ...supplyInput, name: "Azucar" }, db);
    const businessA = await defaultBusinessId(ownerA.id);
    const businessB = await defaultBusinessId(ownerB.id);
    const productA = await createProductService(
      ownerA.id,
      { name: "Pan", monthlyCapacity: 100, yieldQuantity: "10" },
      db,
    );
    const productB = await createProductService(
      ownerB.id,
      { name: "Factura", monthlyCapacity: 50, yieldQuantity: "20" },
      db,
    );
    if (!productA || !productB) throw new Error("product missing");

    await addProductIngredientService(
      ownerA.id,
      productA.id,
      { supplyId: supplyA.id, quantity: "1", unit: "kg" },
      db,
    );
    await addProductIngredientService(
      ownerB.id,
      productB.id,
      { supplyId: supplyB.id, quantity: "2", unit: "kg" },
      db,
    );

    const rowsA = await db.select().from(changes).where(eq(changes.userId, ownerA.id));
    const rowsB = await db.select().from(changes).where(eq(changes.userId, ownerB.id));

    expect(rowsA.length).toBeGreaterThan(3);
    expect(rowsB.length).toBeGreaterThan(3);
    expect(rowsA.every((row) => row.businessId === businessA)).toBe(true);
    expect(rowsB.every((row) => row.businessId === businessB)).toBe(true);
    expect(rowsA.some((row) => row.businessId === businessB)).toBe(false);
    expect(rowsB.some((row) => row.businessId === businessA)).toBe(false);
  });

  it("orders changes across businesses so a sequence can be a version marker", async () => {
    const user = await makeUser();
    const [businessA] = await db
      .insert(businesses)
      .values({ name: "Primer negocio", ownerUserId: user.id })
      .returning({ id: businesses.id });
    const [businessB] = await db
      .insert(businesses)
      .values({ name: "Segundo negocio", ownerUserId: user.id })
      .returning({ id: businesses.id });

    const first = randomUUID();
    const second = randomUUID();
    await db.transaction(async (tx) => {
      await recordChanges(tx, user.id, {
        businessId: businessA.id,
        entityType: "Supply",
        entityId: first,
        before: null,
        after: { name: "Uno" },
      });
      await recordChanges(tx, user.id, {
        businessId: businessB.id,
        entityType: "Supply",
        entityId: second,
        before: null,
        after: { name: "Dos" },
      });
    });

    const beforeMarker = await db.select().from(changes).where(eq(changes.entityId, first));
    const afterMarker = await db.select().from(changes).where(eq(changes.entityId, second));
    expect(beforeMarker).toHaveLength(1);
    expect(afterMarker).toHaveLength(1);
    expect(typeof beforeMarker[0].sequence).toBe("number");
    expect(beforeMarker[0].sequence).toBeLessThan(afterMarker[0].sequence);

    const third = randomUUID();
    await recordChanges(db as never, user.id, {
      businessId: businessA.id,
      entityType: "Supply",
      entityId: third,
      before: null,
      after: { name: "Tres" },
    });
    const after = await db.select().from(changes).where(eq(changes.entityId, third));
    expect(after[0].sequence).toBeGreaterThan(afterMarker[0].sequence);
  });
});
