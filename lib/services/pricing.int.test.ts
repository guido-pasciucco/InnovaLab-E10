import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { getDrizzleClient, type Db } from "@/lib/db/client";
import { businesses, presentations, products } from "@/lib/db/business/table";
import { supplies } from "@/lib/db/supplies/table";
import { and, eq } from "drizzle-orm";

import { createUser, deleteUser, type CreatedUser } from "../../tests/support/factories/user";
import { loadTestEnv } from "../../tests/support/test-env";
import { addPeriodCostLineService } from "./business-cost";
import { getEntityChanges } from "./change-log";
import { getCostDistributionService } from "./cost-distribution";
import {
  getPricingService,
  saveDefaultMarkupPercentService,
  saveSaleRowMarkupPercentService,
} from "./pricing";
import { createProductService } from "./products";
import { updatePresentationService } from "./presentations";
import { createSupplyService, updateSupplyService } from "./supplies";

// Integration tests against the local Supabase stack. One db client per file;
// deleteUser cascades the business, products and period expenses.

const flour = {
  kind: "supply" as const,
  name: "Harina 000",
  purchasePrice: "18750.00",
  purchaseQuantity: "25",
  purchaseUnit: "kg",
};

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
    throw new AggregateError(
      failures.map((f) => f.reason),
      `cleanup failed for ${failures.length} user(s)`,
    );
  }
});

async function makeUser(): Promise<CreatedUser> {
  const user = await createUser();
  users.push(user);
  return user;
}

async function makeProduct(user: CreatedUser, name: string, capacity: number) {
  const supply = await createSupplyService(user.id, flour, db);
  const product = await createProductService(
    user.id,
    {
      name,
      yieldQuantity: "12",
      recipe: [{ supplyId: supply.id, quantity: "250", unit: "g" }],
    },
    db,
  );
  const [presentation] = await db
    .select()
    .from(presentations)
    .where(eq(presentations.productId, product.id));
  await updatePresentationService(user.id, presentation!.id, {
    name: "Unidad",
    unitsPerPresentation: "1",
    monthlyCapacity: capacity,
    packaging: [],
  }, db);

  return product;
}

describe("markup history", () => {
  it("logs the user-entered default and presentation markups", async () => {
    const user = await makeUser();
    const product = await makeProduct(user, "Alfajor", 100);
    const [presentation] = await db
      .select()
      .from(presentations)
      .where(eq(presentations.productId, product.id));

    await saveDefaultMarkupPercentService(user.id, { defaultMarkupPercent: "30" }, db);
    const [business] = await db
      .select({ id: businesses.id })
      .from(businesses)
      .where(eq(businesses.ownerUserId, user.id))
      .limit(1);
    const businessRows = await getEntityChanges(db, user.id, "Business", business.id);
    expect(businessRows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: "defaultMarkupPercent", after: "30" }),
      ]),
    );

    const firstMarkup = await saveSaleRowMarkupPercentService(
      user.id,
      { productId: product.id, presentationId: presentation!.id },
      { markupPercent: "20" },
      db,
    );
    const presentationRows = await getEntityChanges(db, user.id, "Presentation", presentation!.id);
    expect(presentationRows).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: "markupPercent", after: "20" })]),
    );
    expect(firstMarkup).toBe("20.00");
  });
});

// Other integration files run in parallel against the same database, so every
// lookup is scoped to the test user: an unscoped query can pick another
// file's row with the same name.
async function ownProducts(userId: string) {
  const rows = await db
    .select({ product: products })
    .from(products)
    .innerJoin(businesses, eq(products.businessId, businesses.id))
    .where(eq(businesses.ownerUserId, userId));
  return rows.map((row) => row.product);
}

async function makePricedUser(unitCost: string, capacity = 120) {
  const user = await makeUser();
  await makeProduct(user, "Pan flauta", capacity);
  await addPeriodCostLineService(user.id, { concept: "Alquiler", amountPeriod: unitCost }, db);
  const distribution = await getCostDistributionService(user.id, {}, db);
  return { user, distribution };
}

describe("getPricingService", () => {
  it("derives the price from the effective markup and the total unit cost", async () => {
    const { user, distribution } = await makePricedUser("120000");
    const cost = distribution.rows[0].unitCost;
    // 250 g * (18.750 / 25 kg) / 12 = 15.63 + 1.000 of indirect per unit.
    expect(cost).toBe("1015.63");
    await saveDefaultMarkupPercentService(user.id, { defaultMarkupPercent: "30" }, db);

    const result = await getPricingService(user.id, {}, db);

    expect(result.defaultMarkupPercent).toBe("30.00");
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]).toMatchObject({
      markupPercent: "30.00",
      markupSource: "business",
      unitCost: cost,
      price: "1320.32",
      profitUnit: "304.69",
      unavailableCode: null,
    });
  });

  it("uses the presentation markup only for that presentation and falls back to the default", async () => {
    const user = await makeUser();
    const supply = await createSupplyService(user.id, flour, db);
    for (const name of ["Pan flauta", "Facturas"]) {
      await createProductService(
        user.id,
        {
          name,
          yieldQuantity: "12",
          recipe: [{ supplyId: supply.id, quantity: "250", unit: "g" }],
        },
        db,
      );
    }
    await addPeriodCostLineService(user.id, { concept: "Alquiler", amountPeriod: "120000" }, db);
    await saveDefaultMarkupPercentService(user.id, { defaultMarkupPercent: "30" }, db);
    const pan = (await ownProducts(user.id)).find((product) => product.name === "Pan flauta")!;
    const [presentation] = await db
      .select()
      .from(presentations)
      .where(eq(presentations.productId, pan.id));
    await saveSaleRowMarkupPercentService(
      user.id,
      { productId: pan.id, presentationId: presentation!.id },
      { markupPercent: "45" },
      db,
    );

    const result = await getPricingService(user.id, {}, db);

    expect(result.rows.map((row) => [row.name, row.markupPercent, row.markupSource])).toEqual([
      ["Pan flauta · Unidad", "45.00", "presentation"],
      ["Facturas · Unidad", "30.00", "business"],
    ]);
  });

  it("reports a missing markup without a price", async () => {
    const { user } = await makePricedUser("120000");

    const result = await getPricingService(user.id, {}, db);

    expect(result.defaultMarkupPercent).toBeNull();
    expect(result.rows[0]).toMatchObject({
      markupPercent: null,
      markupSource: "none",
      price: null,
      unavailableCode: "NO_MARKUP",
    });
  });

  it("reports a missing unit cost without a price", async () => {
    const user = await makeUser();
    await makeProduct(user, "Pan flauta", 120);
    await saveDefaultMarkupPercentService(user.id, { defaultMarkupPercent: "30" }, db);

    const result = await getPricingService(user.id, {}, db);

    expect(result.rows[0]).toMatchObject({
      unitCost: null,
      price: null,
      unavailableCode: "NO_TOTAL_COST",
    });
  });

  it("recomputes the price when a period expense changes", async () => {
    const { user } = await makePricedUser("120000");
    await saveDefaultMarkupPercentService(user.id, { defaultMarkupPercent: "30" }, db);
    const before = await getPricingService(user.id, {}, db);

    await addPeriodCostLineService(user.id, { concept: "Luz", amountPeriod: "120000" }, db);
    const after = await getPricingService(user.id, {}, db);

    expect(after.rows[0].unitCost).not.toBe(before.rows[0].unitCost);
    expect(after.rows[0].price).not.toBe(before.rows[0].price);
  });

  it("recomputes the price when the supply price changes", async () => {
    const { user } = await makePricedUser("120000");
    await saveDefaultMarkupPercentService(user.id, { defaultMarkupPercent: "30" }, db);
    const before = await getPricingService(user.id, {}, db);
    const [supply] = await db
      .select()
      .from(supplies)
      .where(and(eq(supplies.name, flour.name), eq(supplies.userId, user.id)));

    await updateSupplyService(user.id, supply.id, {
      ...flour,
      purchasePrice: "37500.00",
    }, db);
    const after = await getPricingService(user.id, {}, db);

    expect(after.rows[0].unitCost).not.toBe(before.rows[0].unitCost);
    expect(after.rows[0].price).not.toBe(before.rows[0].price);
  });
});

describe("markup write services", () => {
  // #340 moved the own markup to the presentation: the product row no longer
  // has one, so every write targets the presentation behind the sale row.
  async function ownPresentationOf(productId: string) {
    const [presentation] = await db
      .select()
      .from(presentations)
      .where(eq(presentations.productId, productId));
    if (!presentation) throw new Error("presentation missing");
    return presentation;
  }

  async function saleRowOf(product: { id: string }) {
    return { productId: product.id, presentationId: (await ownPresentationOf(product.id)).id };
  }

  it("clears the business default and the presentation override with null", async () => {
    const { user } = await makePricedUser("120000");
    const [product] = await ownProducts(user.id);
    const target = await saleRowOf(product);
    await saveDefaultMarkupPercentService(user.id, { defaultMarkupPercent: "30" }, db);
    await saveSaleRowMarkupPercentService(user.id, target, { markupPercent: "45" }, db);

    expect(await saveDefaultMarkupPercentService(user.id, { defaultMarkupPercent: null }, db)).toBeNull();
    expect(await saveSaleRowMarkupPercentService(user.id, target, { markupPercent: null }, db)).toBeNull();

    const stored = await db.select().from(presentations).where(eq(presentations.id, target.presentationId));
    const [business] = await db.select().from(businesses).where(eq(businesses.ownerUserId, user.id));
    expect(stored[0].markupPercent).toBeNull();
    expect(business.defaultMarkupPercent).toBeNull();
  });

  it("rejects a non-positive markup", async () => {
    const { user } = await makePricedUser("120000");
    const [product] = await ownProducts(user.id);
    const target = await saleRowOf(product);

    await expect(
      saveDefaultMarkupPercentService(user.id, { defaultMarkupPercent: "0" }, db),
    ).rejects.toThrow();
    await expect(
      saveSaleRowMarkupPercentService(user.id, target, { markupPercent: "0" }, db),
    ).rejects.toThrow();
    await expect(
      saveSaleRowMarkupPercentService(
        user.id,
        {
          productId: "00000000-0000-0000-0000-000000000000",
          presentationId: "00000000-0000-0000-0000-000000000000",
        },
        { markupPercent: "30" },
        db,
      ),
    ).rejects.toMatchObject({ code: "PRODUCT_NOT_FOUND" });
  });

  it("does not modify a deleted product", async () => {
    const { user } = await makePricedUser("120000");
    const [product] = await ownProducts(user.id);
    const target = await saleRowOf(product);
    await db.delete(products).where(eq(products.id, product.id));

    await expect(
      saveSaleRowMarkupPercentService(user.id, target, { markupPercent: "30" }, db),
    ).rejects.toMatchObject({ code: "PRODUCT_NOT_FOUND" });
  });

  it("keeps two users' markups isolated", async () => {
    const a = await makeUser();
    const b = await makeUser();
    const productA = await makeProduct(a, "Pan de A", 120);
    const targetA = await saleRowOf(productA);

    await saveDefaultMarkupPercentService(a.id, { defaultMarkupPercent: "30" }, db);
    await saveSaleRowMarkupPercentService(a.id, targetA, { markupPercent: "45" }, db);

    expect(await saveDefaultMarkupPercentService(b.id, { defaultMarkupPercent: "10" }, db)).toBe("10.00");
    const pricingB = await getPricingService(b.id, {}, db);
    expect(pricingB.defaultMarkupPercent).toBe("10.00");

    await expect(
      saveSaleRowMarkupPercentService(b.id, targetA, { markupPercent: "99" }, db),
    ).rejects.toMatchObject({ code: "PRODUCT_NOT_FOUND" });
  });
});
