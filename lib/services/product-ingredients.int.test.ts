import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { products } from "@/lib/db/business/table";
import { getDrizzleClient, type Db } from "@/lib/db/client";

import { createUser, deleteUser, type CreatedUser } from "../../tests/support/factories/user";
import { loadTestEnv } from "../../tests/support/test-env";
import { getEntityChanges } from "./change-log";
import { getOrCreateDefaultBusiness } from "./calculations";
import { listProductsService } from "./products";
import {
  addProductIngredientService,
  removeProductIngredientService,
  updateProductIngredientService,
} from "./product-ingredients";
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
  if (failures.length > 0) throw new AggregateError(failures.map((f) => f.reason), "cleanup failed");
});

async function makeUser(): Promise<CreatedUser> {
  const user = await createUser();
  users.push(user);
  return user;
}

async function makeSupply(
  user: CreatedUser,
  name: string,
  overrides: Partial<{
    kind: "supply" | "packaging";
    purchasePrice: string;
    purchaseQuantity: string;
    purchaseUnit: string;
  }> = {},
) {
  return createSupplyService(user.id, {
    kind: "supply",
    name,
    purchasePrice: "100.00",
    purchaseQuantity: "1",
    purchaseUnit: "kg",
    ...overrides,
  }, db);
}

async function makeProductWithoutRecipe(user: CreatedUser, name = "Pan flauta") {
  const business = await db.transaction((tx) => getOrCreateDefaultBusiness(tx, user.id));

  const [product] = await db
    .insert(products)
    .values({ businessId: business.id, name, yieldQuantity: 12, isActive: true })
    .returning();

  return product;
}

describe("product ingredient services", () => {
  it("adds one ingredient to a product without a recipe and derives its cost", async () => {
    const user = await makeUser();
    const supply = await makeSupply(user, "Harina 000");
    const product = await makeProductWithoutRecipe(user);

    const updated = await addProductIngredientService(
      user.id,
      product.id,
      { supplyId: supply.id, quantity: "500", unit: "g" },
      db,
    );

    expect(updated?.recipe).toHaveLength(1);
    expect(updated?.recipe[0]).toMatchObject({ supplyId: supply.id, quantity: "500", unit: "g" });
    expect(updated?.variableCosts?.unitCost).toBe("4.17");
  });

  it("updates one line and derives the new cost", async () => {
    const user = await makeUser();
    const supply = await makeSupply(user, "Harina 000");
    const product = await makeProductWithoutRecipe(user);

    await addProductIngredientService(
      user.id,
      product.id,
      { supplyId: supply.id, quantity: "500", unit: "g" },
      db,
    );
    const updated = await updateProductIngredientService(
      user.id,
      product.id,
      supply.id,
      { supplyId: supply.id, quantity: "250", unit: "g" },
      db,
    );

    expect(updated?.recipe[0]?.quantity).toBe("250");
    expect(updated?.variableCosts?.unitCost).toBe("2.08");
  });

  it("removes the last line and leaves the product with no cost and no error code", async () => {
    const user = await makeUser();
    const supply = await makeSupply(user, "Harina 000");
    const product = await makeProductWithoutRecipe(user);

    await addProductIngredientService(
      user.id,
      product.id,
      { supplyId: supply.id, quantity: "500", unit: "g" },
      db,
    );
    const updated = await removeProductIngredientService(user.id, product.id, supply.id, db);

    expect(updated?.recipe).toEqual([]);
    expect(updated?.variableCosts).toBeNull();
    expect(updated?.variableCostsUnavailableCode).toBeNull();
  });

  it("keeps a product without ingredients in the catalog with a null cost", async () => {
    const user = await makeUser();
    await makeProductWithoutRecipe(user, "Producto sin receta");

    const listed = await listProductsService(user.id, db);
    expect(listed).toEqual([
      expect.objectContaining({ name: "Producto sin receta", recipe: [], variableCosts: null }),
    ]);
  });

  it("rejects a supply owned by another user", async () => {
    const owner = await makeUser();
    const other = await makeUser();
    const supply = await makeSupply(other, "Harina ajena");
    const product = await makeProductWithoutRecipe(owner);

    await expect(
      addProductIngredientService(
        owner.id,
        product.id,
        { supplyId: supply.id, quantity: "500", unit: "g" },
        db,
      ),
    ).rejects.toMatchObject({ code: "SUPPLY_NOT_FOUND" });
  });

  it("rejects packaging as an ingredient", async () => {
    const user = await makeUser();
    const packaging = await makeSupply(user, "Caja", { kind: "packaging" });
    const product = await makeProductWithoutRecipe(user);

    await expect(
      addProductIngredientService(
        user.id,
        product.id,
        { supplyId: packaging.id, quantity: "1", unit: "unidad" },
        db,
      ),
    ).rejects.toMatchObject({ code: "SUPPLY_NOT_INGREDIENT" });
  });

  it("rejects a unit from another family", async () => {
    const user = await makeUser();
    const supply = await makeSupply(user, "Harina 000");
    const product = await makeProductWithoutRecipe(user);

    await expect(
      addProductIngredientService(
        user.id,
        product.id,
        { supplyId: supply.id, quantity: "500", unit: "L" },
        db,
      ),
    ).rejects.toMatchObject({ code: "VALIDATION" });
  });

  it("rejects a duplicate supply line", async () => {
    const user = await makeUser();
    const supply = await makeSupply(user, "Harina 000");
    const product = await makeProductWithoutRecipe(user);
    const line = { supplyId: supply.id, quantity: "500", unit: "g" };

    await addProductIngredientService(user.id, product.id, line, db);

    await expect(
      addProductIngredientService(user.id, product.id, line, db),
    ).rejects.toMatchObject({ code: "VALIDATION" });
  });

  it("records a change for each line write in the same transaction", async () => {
    const user = await makeUser();
    const supply = await makeSupply(user, "Harina 000");
    const product = await makeProductWithoutRecipe(user);
    const entityId = `${product.id}:${supply.id}`;

    await addProductIngredientService(
      user.id,
      product.id,
      { supplyId: supply.id, quantity: "500", unit: "g" },
      db,
    );
    const afterAdd = await getEntityChanges(db, user.id, "ProductIngredient", entityId);
    expect(afterAdd.length).toBeGreaterThan(0);
    expect(afterAdd.every((change) => change.before === null)).toBe(true);

    await updateProductIngredientService(
      user.id,
      product.id,
      supply.id,
      { supplyId: supply.id, quantity: "250", unit: "g" },
      db,
    );
    const afterUpdate = await getEntityChanges(db, user.id, "ProductIngredient", entityId);
    expect(afterUpdate.length).toBeGreaterThan(afterAdd.length);
    expect(afterUpdate.some((change) => change.field === "quantity")).toBe(true);

    await removeProductIngredientService(user.id, product.id, supply.id, db);
    const afterRemove = await getEntityChanges(db, user.id, "ProductIngredient", entityId);
    expect(afterRemove.some((change) => change.field === "quantity" && change.after === null)).toBe(true);
  });

  it("does not expose another user's product", async () => {
    const owner = await makeUser();
    const other = await makeUser();
    const supply = await makeSupply(other, "Harina ajena");
    const product = await makeProductWithoutRecipe(owner);

    await expect(
      addProductIngredientService(
        other.id,
        product.id,
        { supplyId: supply.id, quantity: "500", unit: "g" },
        db,
      ),
    ).resolves.toBeNull();
  });
});
