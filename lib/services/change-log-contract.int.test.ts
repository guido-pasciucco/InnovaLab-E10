import { randomUUID } from "node:crypto";

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { and, eq, sql } from "drizzle-orm";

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

// Independent contract probes derived from the phase 1 specs S1-S8. They cover
// the boundaries the service-level tests do not: owner scoping, range edges,
// raw-SQL immutability, exact decimal strings and a rejected validation save.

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
    throw new AggregateError(failures.map((f) => f.reason), "cleanup failed");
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

describe("change log contract probes", () => {
  it("keeps a monetary decimal as a string through the DB round trip", async () => {
    const user = await makeUser();
    const supply = await createSupplyService(user.id, supplyInput, db);

    const row = (await getEntityChanges(db, user.id, "Supply", supply.id)).find(
      (entry) => entry.field === "purchasePrice",
    );

    expect(typeof row?.after).toBe("string");
    expect(row?.after).toBe("18750");
    expect(row?.before).toBeNull();
  });

  it("preserves an exact high-precision decimal string through the jsonb round trip", async () => {
    const user = await makeUser();
    const entityId = randomUUID();
    const exact = "0.123456789012345678901234567891";

    await db.transaction(async (tx) =>
      recordChanges(tx, user.id, { businessId: await businessIdFor(user.id),
        entityType: "Supply",
        entityId,
        before: null,
        after: { amount: exact },
      }),
    );

    const row = (await getEntityChanges(db, user.id, "Supply", entityId)).find(
      (entry) => entry.field === "amount",
    );

    expect(typeof row?.after).toBe("string");
    expect(row?.after).toBe(exact);
  });

  it("writes no rows when a product save repeats identical values with a regenerated recipe", async () => {
    const user = await makeUser();
    const supply = await createSupplyService(user.id, supplyInput, db);
    const input = {
      name: "Pan flauta",
      monthlyCapacity: null,
      yieldQuantity: "12",
      recipe: [{ supplyId: supply.id, quantity: "250", unit: "g" }],
    };
    const product = await createProductService(user.id, input, db);

    const before = await getEntityChanges(db, user.id, "Product", product.id);
    const beforeLines = await getEntityChanges(
      db,
      user.id,
      "ProductIngredient",
      `${product.id}:${supply.id}`,
    );

    await updateProductService(user.id, product.id, input, db);

    const after = await getEntityChanges(db, user.id, "Product", product.id);
    const afterLines = await getEntityChanges(
      db,
      user.id,
      "ProductIngredient",
      `${product.id}:${supply.id}`,
    );

    expect(after).toHaveLength(before.length);
    expect(afterLines).toHaveLength(beforeLines.length);
  });

  it("shares one change set id across two fields changed in one real save", async () => {
    const user = await makeUser();
    const supply = await createSupplyService(user.id, supplyInput, db);
    const creationSets = new Set(
      (await getEntityChanges(db, user.id, "Supply", supply.id)).map((row) => row.changeSetId),
    );

    await updateSupplyService(
      user.id,
      supply.id,
      { ...supplyInput, name: "Harina integral", purchasePrice: "19500.50" },
      db,
    );

    const rows = (await getEntityChanges(db, user.id, "Supply", supply.id)).filter(
      (row) => !creationSets.has(row.changeSetId) && ["name", "purchasePrice"].includes(row.field),
    );

    expect(rows).toHaveLength(2);
    expect(new Set(rows.map((row) => row.changeSetId)).size).toBe(1);
    expect(rows.find((row) => row.field === "purchasePrice")?.after).toBe("19500.5");
  });

  it("scopes every history read to the verified owner", async () => {
    const owner = await makeUser();
    const other = await makeUser();
    const entityId = randomUUID();
    const actorId = randomUUID();
    const from = new Date(Date.now() - 60_000);
    const to = new Date(Date.now() + 60_000);

    await db.transaction(async (tx) =>
      recordChanges(tx, owner.id, { businessId: await businessIdFor(owner.id),
        entityType: "Supply",
        entityId,
        before: null,
        after: { name: "Harina" },
        actorId,
      }),
    );

    expect(await getEntityChanges(db, other.id, "Supply", entityId)).toEqual([]);
    expect(await getChangesInRange(db, other.id, from, to)).toEqual([]);
    expect(await getChangesByActor(db, other.id, actorId)).toEqual([]);
    expect(await getEntityChanges(db, owner.id, "Supply", entityId)).toHaveLength(1);
  });

  it("applies inclusive-from and exclusive-to range boundaries in ascending order", async () => {
    const user = await makeUser();
    const setId = randomUUID();
    const mid = new Date("2026-01-15T12:00:00.000Z");
    const early = new Date(mid.getTime() - 60_000);
    const late = new Date(mid.getTime() + 60_000);

    await db.insert(changes).values([
      {
        changeSetId: setId,
        userId: user.id,
        entityType: "Supply",
        entityId: "early",
        field: "name",
        before: null,
        after: { value: "E" },
        occurredAt: early,
      },
      {
        changeSetId: setId,
        userId: user.id,
        entityType: "Supply",
        entityId: "mid",
        field: "name",
        before: null,
        after: { value: "M" },
        occurredAt: mid,
      },
      {
        changeSetId: setId,
        userId: user.id,
        entityType: "Supply",
        entityId: "late",
        field: "name",
        before: null,
        after: { value: "L" },
        occurredAt: late,
      },
    ]);

    const bounded = await getChangesInRange(db, user.id, mid, late);
    expect(bounded.map((row) => row.entityId)).toEqual(["mid"]);

    const all = await getChangesInRange(db, user.id, early, new Date(late.getTime() + 1));
    expect(all.map((row) => row.entityId)).toEqual(["early", "mid", "late"]);
  });

  it("rejects raw SQL UPDATE and DELETE on the history table", async () => {
    const user = await makeUser();

    await db.transaction(async (tx) =>
      recordChanges(tx, user.id, { businessId: await businessIdFor(user.id),
        entityType: "Supply",
        entityId: "immutable",
        before: null,
        after: { name: "Harina" },
      }),
    );

    const [row] = await db
      .select()
      .from(changes)
      .where(and(eq(changes.userId, user.id), eq(changes.entityType, "Supply")));

    expect(
      await rejectionMessages(db.execute(sql`UPDATE changes SET field = 'tampered' WHERE id = ${row.id}`)),
    ).toContain("append-only");
    expect(
      await rejectionMessages(db.execute(sql`DELETE FROM changes WHERE id = ${row.id}`)),
    ).toContain("append-only");
  });

  it("leaves the stored row byte-identical after rejected UPDATE and DELETE", async () => {
    const user = await makeUser();

    await db.transaction(async (tx) =>
      recordChanges(tx, user.id, { businessId: await businessIdFor(user.id),
        entityType: "Supply",
        entityId: "immutable-bytes",
        before: null,
        after: { name: "Harina" },
      }),
    );

    const [row] = await db
      .select()
      .from(changes)
      .where(and(eq(changes.userId, user.id), eq(changes.entityId, "immutable-bytes")));
    const original = JSON.stringify(row);

    await rejectionMessages(db.execute(sql`UPDATE changes SET field = 'tampered' WHERE id = ${row.id}`));
    await rejectionMessages(db.execute(sql`DELETE FROM changes WHERE id = ${row.id}`));

    const [after] = await db.select().from(changes).where(eq(changes.id, row.id));
    expect(JSON.stringify(after)).toBe(original);
  });

  it("writes no history row when a save fails validation", async () => {
    const user = await makeUser();
    const supply = await createSupplyService(user.id, supplyInput, db);
    const before = await getEntityChanges(db, user.id, "Supply", supply.id);

    await expect(
      updateSupplyService(user.id, supply.id, { ...supplyInput, purchasePrice: "-5" }, db),
    ).rejects.toThrow();

    const after = await getEntityChanges(db, user.id, "Supply", supply.id);
    expect(after).toEqual(before);
  });
});
