import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { eq, sql } from "drizzle-orm";

import { businesses } from "@/lib/db/business/table";
import { getDrizzleClient, type Db } from "@/lib/db/client";

import { createUser, deleteUser, type CreatedUser } from "../../tests/support/factories/user";
import { loadTestEnv } from "../../tests/support/test-env";
import { createSupplyService } from "./supplies";
import { createVersionService, getVersionService, listVersionsService } from "./versions";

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

async function makeBusinessId(userId: string) {
  const [business] = await db
    .select({ id: businesses.id })
    .from(businesses)
    .where(eq(businesses.ownerUserId, userId))
    .limit(1);
  if (business) return business.id;
  const [created] = await db
    .insert(businesses)
    .values({ name: "Mi negocio", ownerUserId: userId })
    .returning({ id: businesses.id });
  return created.id;
}

describe("versions service", () => {
  it("numbers versions per business and marks the current history point", async () => {
    const user = await makeUser();
    await createSupplyService(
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
    const businessId = await makeBusinessId(user.id);

    const first = await createVersionService(user.id, businessId, db);
    const second = await createVersionService(user.id, businessId, db);

    expect(first.number).toBe(1);
    expect(second.number).toBe(2);
    expect(second.markerSequence).toBeGreaterThanOrEqual(first.markerSequence);

    const listed = await listVersionsService(user.id, businessId, db);
    expect(listed.map((version) => version.number)).toEqual([2, 1]);

    const detail = await getVersionService(user.id, businessId, first.id, db);
    expect(detail?.state.supplies.map((row) => row.fields.name)).toContain("Harina 000");
  });

  it("rejects generation while another transaction holds the business lock", async () => {
    const user = await makeUser();
    const businessId = await makeBusinessId(user.id);

    await db.transaction(async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${'business:' + businessId}, 0))`,
      );
      await expect(createVersionService(user.id, businessId, db)).rejects.toMatchObject({
        code: "VERSION_BUSY",
      });
    });
  });

  it("does not expose another owner's version", async () => {
    const owner = await makeUser();
    const other = await makeUser();
    const businessId = await makeBusinessId(owner.id);
    const version = await createVersionService(owner.id, businessId, db);

    expect(await getVersionService(other.id, businessId, version.id, db)).toBeNull();
  });
});
