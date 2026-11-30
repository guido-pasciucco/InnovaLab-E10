import { randomUUID } from "node:crypto";

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { eq } from "drizzle-orm";

import { businesses } from "@/lib/db/business/table";
import { changes } from "@/lib/db/changes/table";
import { getDrizzleClient, type Db } from "@/lib/db/client";

import { createUser, deleteUser, type CreatedUser } from "../../tests/support/factories/user";
import { loadTestEnv } from "../../tests/support/test-env";
import {
  getChangesByActor,
  getChangesInRange,
  getEntityChanges,
  recordChanges,
} from "./change-log";
import { createProductService, updateProductService } from "./products";
import { createSupplyService, updateSupplyService } from "./supplies";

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
  if (failures.length > 0) {
    throw new AggregateError(failures.map((f) => f.reason), `cleanup failed`);
  }
});

async function makeUser(): Promise<CreatedUser> {
  const user = await createUser();
  users.push(user);
  return user;
}

async function businessIdFor(userId: string) {
  const [existing] = await db
    .select({ id: businesses.id })
    .from(businesses)
    .where(eq(businesses.ownerUserId, userId))
    .limit(1);
  if (existing) return existing.id;
  const [created] = await db
    .insert(businesses)
    .values({ name: "Mi negocio", ownerUserId: userId })
    .returning({ id: businesses.id });
  return created.id;
}

describe("recordChanges", () => {
  it("writes one row per entered field on creation", async () => {
    const user = await makeUser();

    const supply = await createSupplyService(user.id, supplyInput, db);
    const rows = await getEntityChanges(db, user.id, "Supply", supply.id);

    expect(rows.map((row) => row.field).sort()).toEqual([
      "kind",
      "name",
      "purchasePrice",
      "purchaseQuantity",
      "purchaseUnit",
    ]);
    expect(rows.every((row) => row.before === null)).toBe(true);
    expect(new Set(rows.map((row) => row.changeSetId)).size).toBe(1);
  });

  it("writes no rows when a save changes nothing", async () => {
    const user = await makeUser();
    const supply = await createSupplyService(user.id, supplyInput, db);
    const before = await getEntityChanges(db, user.id, "Supply", supply.id);

    await updateSupplyService(user.id, supply.id, supplyInput, db);
    const after = await getEntityChanges(db, user.id, "Supply", supply.id);

    expect(after).toHaveLength(before.length);
  });

  it("writes before and after for the fields that changed", async () => {
    const user = await makeUser();
    const supply = await createSupplyService(user.id, supplyInput, db);

    const beforeCount = (await getEntityChanges(db, user.id, "Supply", supply.id)).length;

    await updateSupplyService(user.id, supply.id, { ...supplyInput, name: "Harina integral" }, db);
    const rows = await getEntityChanges(db, user.id, "Supply", supply.id);
    const nameRow = rows.find((row) => row.field === "name");

    expect(nameRow?.before).toBe("Harina 000");
    expect(nameRow?.after).toBe("Harina integral");
    expect(rows).toHaveLength(beforeCount + 1);
    expect(rows.filter((row) => row.field !== "name")).toHaveLength(beforeCount - 1);
  });

  it("rolls back rows when the surrounding transaction fails", async () => {
    const user = await makeUser();
    const changeSetId = randomUUID();

    await expect(
      db.transaction(async (tx) => {
        await recordChanges(tx, user.id, { businessId: await businessIdFor(user.id),
          entityType: "Supply",
          entityId: "rolled-back",
          before: null,
          after: { name: "Harina" },
          changeSetId,
        });
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");

    const rows = await db.select().from(changes).where(eq(changes.changeSetId, changeSetId));
    expect(rows).toEqual([]);
  });

  it("rejects UPDATE and DELETE on the history table", async () => {
    const user = await makeUser();
    const changeSetId = randomUUID();
    await db.transaction(async (tx) =>
      recordChanges(tx, user.id, { businessId: await businessIdFor(user.id),
        entityType: "Supply",
        entityId: "immutable",
        before: null,
        after: { name: "Harina" },
        changeSetId,
      }),
    );
    const [row] = await db.select().from(changes).where(eq(changes.changeSetId, changeSetId));

    expect(
      await rejectionMessages(db.update(changes).set({ field: "tampered" }).where(eq(changes.id, row.id))),
    ).toContain("append-only");
    expect(await rejectionMessages(db.delete(changes).where(eq(changes.id, row.id)))).toContain(
      "append-only",
    );
  });

  it("queries history by entity, range and actor", async () => {
    const user = await makeUser();
    const actorId = randomUUID();
    const entityId = randomUUID();
    const from = new Date(Date.now() - 60_000);
    const to = new Date(Date.now() + 60_000);

    await db.transaction(async (tx) =>
      recordChanges(tx, user.id, { businessId: await businessIdFor(user.id),
        entityType: "Supply",
        entityId,
        before: null,
        after: { name: "Harina" },
        actorId,
      }),
    );

    expect(await getEntityChanges(db, user.id, "Supply", entityId)).toHaveLength(1);
    expect(await getChangesInRange(db, user.id, from, to)).toHaveLength(1);
    expect(await getChangesByActor(db, user.id, actorId)).toHaveLength(1);
  });
});

describe("business-scoped history", () => {
  it("stamps rows with the owner's business and an ordered sequence", async () => {
    const user = await makeUser();
    const businessId = await businessIdFor(user.id);
    await createSupplyService(user.id, supplyInput, db);

    const rows = await db
      .select()
      .from(changes)
      .where(eq(changes.businessId, businessId))
      .orderBy(changes.sequence);

    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((row) => row.businessId === businessId)).toBe(true);
    const sequences = rows.map((row) => row.sequence);
    expect(sequences.every((value) => typeof value === "number")).toBe(true);
    expect(sequences.every((value, index) => index === 0 || value > sequences[index - 1])).toBe(
      true,
    );
  });

  it("assigns distinct sequence values to two records in one transaction", async () => {
    const user = await makeUser();
    const businessId = await businessIdFor(user.id);
    const first = randomUUID();
    const second = randomUUID();

    await db.transaction(async (tx) => {
      await recordChanges(tx, user.id, {
        businessId,
        entityType: "Supply",
        entityId: first,
        before: null,
        after: { name: "Primera" },
      });
      await recordChanges(tx, user.id, {
        businessId,
        entityType: "Supply",
        entityId: second,
        before: null,
        after: { name: "Segunda" },
      });
    });

    const rows = await db
      .select()
      .from(changes)
      .where(eq(changes.businessId, businessId))
      .orderBy(changes.sequence);
    const sequences = rows.map((row) => row.sequence);
    expect(new Set(sequences).size).toBe(sequences.length);
    expect(sequences[0]).toBeLessThan(sequences[1]);
  });
});

describe("product recipe history", () => {
  it("logs recipe lines keyed by product and supply", async () => {
    const user = await makeUser();
    const supply = await createSupplyService(user.id, supplyInput, db);
    const product = await createProductService(user.id, {
      name: "Pan flauta",
      monthlyCapacity: null,
      yieldQuantity: "12",
      recipe: [{ supplyId: supply.id, quantity: "250", unit: "g" }],
    }, db);

    await updateProductService(
      user.id,
      product.id,
      {
        name: "Pan flauta",
        monthlyCapacity: null,
        yieldQuantity: "12",
        recipe: [{ supplyId: supply.id, quantity: "300", unit: "g" }],
      },
      db,
    );

    const rows = await getEntityChanges(
      db,
      user.id,
      "ProductIngredient",
      `${product.id}:${supply.id}`,
    );
    const quantityRow = rows.find((row) => row.field === "quantity");

    expect(quantityRow?.before).toBe("250");
    expect(quantityRow?.after).toBe("300");

    const derivedRows = await getEntityChanges(db, user.id, "Product", product.id);
    expect(derivedRows.some((row) => row.field.startsWith("variableCost"))).toBe(false);
  });
});

async function rejectionMessages(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return "";
  } catch (error) {
    return collectErrorMessages(error);
  }
}

function collectErrorMessages(error: unknown, seen = new Set<unknown>()): string {
  if (typeof error !== "object" || error === null || seen.has(error)) return "";
  seen.add(error);
  const message = "message" in error && typeof error.message === "string" ? error.message : "";
  const cause = "cause" in error ? error.cause : undefined;
  return [message, collectErrorMessages(cause, seen)].filter(Boolean).join(" ");
}

