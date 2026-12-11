import { randomUUID } from "node:crypto";

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { eq } from "drizzle-orm";

import { businesses, presentations } from "@/lib/db/business/table";
import { changes } from "@/lib/db/changes/table";
import { getDrizzleClient, type Db } from "@/lib/db/client";
import { versions } from "@/lib/db/versions/table";

import { createUser, deleteUser, type CreatedUser } from "../../tests/support/factories/user";
import { loadTestEnv } from "../../tests/support/test-env";
import { addPeriodCostLineService, removePeriodCostLineService } from "./business-cost";
import { recordChanges } from "./change-log";
import { createPresentationService, deletePresentationService } from "./presentations";
import { saveDefaultMarkupPercentService, saveSaleRowMarkupPercentService } from "./pricing";
import { createProductService } from "./products";
import { createSupplyService, deleteSupplyService } from "./supplies";
import { createVersionService, getVersionService, listVersionsService } from "./versions";
import { deriveVersionResults } from "./version-results";

// Independent phase 2 probes: lock semantics, reconstruction at a marker,
// owner scoping and derived results. Committing them as regression tests.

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

async function bizId(userId: string) {
  const [business] = await db
    .select({ id: businesses.id })
    .from(businesses)
    .where(eq(businesses.ownerUserId, userId))
    .limit(1);
  if (business) return business.id;
  const [created] = await db
    .insert(businesses)
    .values({ name: "Negocio", ownerUserId: userId })
    .returning({ id: businesses.id });
  return created.id;
}

const supply = (name: string, kind: "supply" | "packaging" = "supply") => ({
  kind,
  name,
  purchasePrice: "1000.00",
  purchaseQuantity: "1",
  purchaseUnit: kind === "packaging" ? "unidad" : "kg",
});

describe("independent phase 2 probes", () => {
  it("rejects generation during a real write and allows the next one", async () => {
    const user = await makeUser();
    const businessId = await bizId(user.id);
    const beforeVersions = (await db.select().from(versions).where(eq(versions.businessId, businessId))).length;
    const beforeChanges = (
      await db.select({ id: changes.id }).from(changes).where(eq(changes.businessId, businessId))
    ).length;

    await db.transaction(async (tx) => {
      await recordChanges(tx, user.id, {
        businessId,
        entityType: "Supply",
        entityId: randomUUID(),
        before: null,
        after: { name: "En curso" },
      });
      await expect(createVersionService(user.id, businessId, db)).rejects.toMatchObject({
        code: "VERSION_BUSY",
      });
    });

    expect(
      (await db.select().from(versions).where(eq(versions.businessId, businessId))).length,
    ).toBe(beforeVersions);
    expect(
      (await db.select({ id: changes.id }).from(changes).where(eq(changes.businessId, businessId)))
        .length,
    ).toBe(beforeChanges + 1);

    const version = await createVersionService(user.id, businessId, db);
    expect(version.number).toBe(1);
    expect((await listVersionsService(user.id, businessId, db)).map((v) => v.number)).toEqual([1]);
  });

  it("locks per business, not per user", async () => {
    const user = await makeUser();
    const first = await bizId(user.id);
    const [second] = await db
      .insert(businesses)
      .values({ name: "Otro", ownerUserId: user.id })
      .returning({ id: businesses.id });

    await db.transaction(async (tx) => {
      await recordChanges(tx, user.id, {
        businessId: first,
        entityType: "Supply",
        entityId: randomUUID(),
        before: null,
        after: { name: "A" },
      });
      const other = await createVersionService(user.id, second.id, db);
      expect(other.number).toBe(1);
    });
    expect((await createVersionService(user.id, first, db)).number).toBe(1);
  });

  it("reconstructs entered state at a marker and excludes later edits", async () => {
    const user = await makeUser();
    const businessId = await bizId(user.id);
    const flour = await createSupplyService(user.id, supply("Harina 000"), db);
    const box = await createSupplyService(user.id, supply("Caja", "packaging"), db);
    const product = await createProductService(
      user.id,
      {
        name: "Pan",
        yieldQuantity: "10",
        recipe: [{ supplyId: flour.id, quantity: "1", unit: "kg" }],
      },
      db,
    );
    const presentation = await createPresentationService(
      user.id,
      product.id,
      {
        name: "Caja x6",
        unitsPerPresentation: "6",
        packaging: [{ supplyId: box.id, quantity: "1", unit: "unidad" }],
      },
      db,
    );
    if (!presentation || !product) throw new Error("fixture missing");
    // #340: the product is born with its default "Unidad" presentation, and the
    // own markup lives there — the product row no longer has one.
    const [unit] = await db
      .select()
      .from(presentations)
      .where(eq(presentations.productId, product.id));
    if (!unit) throw new Error("default presentation missing");
    const rent = await addPeriodCostLineService(
      user.id,
      { period: "2026-11", concept: "Alquiler", amountPeriod: "120000.00" },
      db,
    );
    await saveDefaultMarkupPercentService(user.id, { defaultMarkupPercent: "30" }, db);
    const firstMarkup = await saveSaleRowMarkupPercentService(
      user.id,
      { productId: product.id, presentationId: unit.id },
      { markupPercent: "20" },
      db,
    );
    const firstVersion = await createVersionService(user.id, businessId, db);

    await createSupplyService(user.id, supply("Azucar"), db);
    const temporal = await createSupplyService(user.id, supply("Temporal"), db);
    await deleteSupplyService(user.id, temporal.id, db);
    const secondMarkup = await saveSaleRowMarkupPercentService(
      user.id,
      { productId: product.id, presentationId: unit.id },
      { markupPercent: "40" },
      db,
    );
    await addPeriodCostLineService(
      user.id,
      { period: "2026-11", concept: "Luz", amountPeriod: "5000.00" },
      db,
    );
    await removePeriodCostLineService(user.id, rent.id, db);
    await deletePresentationService(user.id, presentation.id, db);
    const secondVersion = await createVersionService(user.id, businessId, db);

    const first = (await getVersionService(user.id, businessId, firstVersion.id, db))!.state;
    expect(first.business).toEqual(expect.objectContaining({ defaultMarkupPercent: "30" }));
    expect(first.supplies.map((row) => row.fields.name)).toContain("Harina 000");
    expect(first.supplies.map((row) => row.fields.name)).not.toContain("Azucar");
    expect(first.products).toHaveLength(1);
    expect(first.periodCostLines.map((row) => row.fields.concept)).toEqual(["Alquiler"]);
    // Default "Unidad" plus the "Caja x6" created for this fixture (#340).
    expect(first.presentations).toHaveLength(2);
    const firstUnit = first.presentations.find((row) => row.fields.name === "Unidad");
    expect(Number(firstUnit?.fields.markupPercent)).toBe(Number(firstMarkup));
    expect(first.recipe).toEqual([
      expect.objectContaining({ productId: product.id, supplyId: flour.id, quantity: "1" }),
    ]);
    expect(first.packaging).toEqual([
      expect.objectContaining({ presentationId: presentation.id, supplyId: box.id, quantity: "1" }),
    ]);
    const results = deriveVersionResults(first);
    expect(results[0].productId).toBe(product.id);
    expect(results[0].unavailableCode).toBeNull();
    expect(results[0].suggestedPrice).not.toBeNull();

    const second = (await getVersionService(user.id, businessId, secondVersion.id, db))!.state;
    expect(second.supplies.map((row) => row.fields.name)).toContain("Azucar");
    expect(second.supplies.map((row) => row.fields.name)).not.toContain("Temporal");
    // The markup lives on the presentation only (#340): writing a sale-row
    // markup must leave products.markup_percent untouched.
    expect(second.products[0].fields.markupPercent ?? null).toBeNull();
    expect(second.periodCostLines.map((row) => row.fields.concept)).toEqual(["Luz"]);
    // Only "Caja x6" was deleted; the default "Unidad" must survive it (#340).
    expect(second.presentations).toHaveLength(1);
    const secondUnit = second.presentations.find((row) => row.fields.name === "Unidad");
    expect(Number(secondUnit?.fields.markupPercent)).toBe(Number(secondMarkup));
    expect(second.packaging).toHaveLength(0);
    expect(secondVersion.markerSequence).toBeGreaterThan(firstVersion.markerSequence);
  });

  it("rejects a foreign owner in list, detail and create", async () => {
    const owner = await makeUser();
    const other = await makeUser();
    const businessId = await bizId(owner.id);
    const version = await createVersionService(owner.id, businessId, db);
    const before = (await db.select().from(versions)).length;

    expect(await getVersionService(other.id, businessId, version.id, db)).toBeNull();
    expect(await listVersionsService(other.id, businessId, db)).toEqual([]);
    await expect(createVersionService(other.id, businessId, db)).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    expect((await db.select().from(versions)).length).toBe(before);
  });
});
