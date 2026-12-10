import { randomUUID } from "node:crypto";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import postgres from "postgres";
import { afterEach, describe, expect, it } from "vitest";
import { migrateDatabase } from "../../scripts/deploy/migrate-database";
import { canonicalChangeValue } from "../services/change-log-diff";
import { assertLocalUrl } from "../../tests/support/test-env";

const adminUrl = process.env.MIGRATION_TEST_DATABASE_URL
  ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
assertLocalUrl("MIGRATION_TEST_DATABASE_URL", adminUrl);

const root = join(process.cwd(), "drizzle");
const journal = JSON.parse(readFileSync(join(root, "meta/_journal.json"), "utf8")) as {
  entries: { idx: number; tag: string; when: number }[];
};
const backfillTag = "products_capacity_moves_to_presentations";
const backfill = journal.entries.find((e) => e.tag.endsWith(backfillTag));
if (!backfill) throw new Error("capacity backfill migration missing from the journal");
// The newest migration main had already deployed when #340 merged. Drizzle
// skips any migration older than the newest one a database has recorded, so the
// capacity migrations must sort after it.
const mainBaseline = journal.entries.find((e) => e.tag === "20261210150300_analyst_supplier_views");
if (!mainBaseline) throw new Error("main baseline migration missing from the journal");
const deployed = journal.entries.slice(0, journal.entries.indexOf(mainBaseline) + 1);
const userId = "6c0f5e0e-2b8a-4f43-9d0c-3400000000a1";
const created: { name: string; client: postgres.Sql; folder: string }[] = [];
const prefix = "cap340_";

async function database() {
  const admin = postgres(adminUrl, { max: 1, onnotice: () => {} });
  const name = `${prefix}${randomUUID().replaceAll("-", "")}`;
  await admin`create database ${admin(name)}`;
  await admin`alter database ${admin(name)} set search_path to public, extensions`;
  await admin.end();
  const url = new URL(adminUrl);
  url.pathname = `/${name}`;
  const client = postgres(url.toString(), {
    max: 1, onnotice: () => {}, connection: { search_path: "public,extensions" },
  });
  const folder = mkdtempSync(join(tmpdir(), "cap340-migrations-"));
  created.push({ name, client, folder });
  // Only Supabase's Auth boundary is bootstrapped; the application DDL comes
  // from the real migrations.
  await client.unsafe(`
    CREATE SCHEMA auth;
    CREATE SCHEMA extensions;
    CREATE TABLE auth.users (id uuid PRIMARY KEY, raw_user_meta_data jsonb DEFAULT '{}');
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
      $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  `);
  return { client, url: url.toString(), folder };
}

async function applyDeployedHistory(url: string, folder: string) {
  mkdirSync(join(folder, "meta"), { recursive: true });
  writeFileSync(join(folder, "meta/_journal.json"), JSON.stringify({ ...journal, entries: deployed }));
  for (const e of deployed) copyFileSync(join(root, `${e.tag}.sql`), join(folder, `${e.tag}.sql`));
  await migrateDatabase(url, folder);
}

async function product(client: postgres.Sql, businessId: string, name: string, capacity: number | null, markup: string | null) {
  const [row] = await client`insert into public.products (business_id, name, monthly_capacity, markup_percent)
    values (${businessId}, ${name}, ${capacity}, ${markup}) returning id`;
  return row.id as string;
}

async function presentationsOf(client: postgres.Sql, productId: string) {
  return client`select name, units_per_presentation::text as units, monthly_capacity, markup_percent::text as markup
    from public.presentations where product_id = ${productId} order by name`;
}

async function capacityChangesOf(client: postgres.Sql, productId: string) {
  return client`select c.after, jsonb_typeof(c.after->'value') as kind
    from public.changes c
    join public.presentations p on p.id::text = c.entity_id::text
    where p.product_id = ${productId} and c.entity_type = 'Presentation' and c.field = 'monthlyCapacity'`;
}

async function migratedCatalog() {
  const { client, url, folder } = await database();
  await applyDeployedHistory(url, folder);
  await client`insert into auth.users (id) values (${userId})`;
  const [business] = await client`insert into public.businesses (owner_user_id, name)
    values (${userId}, 'Velas de cera') returning id`;
  const ids = {
    loaded: await product(client, business.id, "Vela grande", 120, "25.00"),
    notLoaded: await product(client, business.id, "Vela chica", null, null),
    zero: await product(client, business.id, "Vela mediana", 0, null),
    withPresentation: await product(client, business.id, "Vela aromática", 50, null),
  };
  await client`insert into public.presentations (product_id, name, units_per_presentation, monthly_capacity)
    values (${ids.withPresentation}, 'Caja x6', 6, 10)`;

  // The deploy runs the whole journal against the already migrated database.
  await migrateDatabase(url, root);

  return { client, ids };
}

afterEach(async () => {
  const admin = postgres(adminUrl, { max: 1, onnotice: () => {} });
  const results = await Promise.allSettled(created.splice(0).map(async ({ name, client, folder }) => {
    await client.end();
    // Only names generated above, never an environment-provided database name.
    if (!new RegExp(`^${prefix}[a-f0-9]{32}$`).test(name)) throw new Error("Unsafe cleanup name");
    await admin`drop database ${admin(name)} with (force)`;
    rmSync(folder, { recursive: true });
  }));
  await admin.end();
  const failures = results.filter((r) => r.status === "rejected");
  if (failures.length) throw new AggregateError(failures.map((r) => r.reason), "Migration test cleanup failed");
});

describe(`${backfillTag} migration`, () => {
  it("runs after every migration a deployed database already has", () => {
    const latestDeployed = Math.max(...deployed.map((e) => e.when));
    const drop = journal.entries.find((e) => e.tag.endsWith("products_drop_monthly_capacity"));

    expect(backfill.when).toBeGreaterThan(latestDeployed);
    expect(drop?.when).toBeGreaterThan(backfill.when);
  });

  it("moves a loaded capacity and markup to a default presentation when the product has none", async () => {
    const { client, ids } = await migratedCatalog();

    expect(await presentationsOf(client, ids.loaded)).toEqual([
      { name: "Unidad", units: "1.0000", monthly_capacity: 120, markup: "25.00" },
    ]);
  });

  it.each([
    ["notLoaded", null],
    ["zero", 0],
  ] as const)("keeps the %s capacity as %s in the default presentation", async (key, expected) => {
    const { client, ids } = await migratedCatalog();

    const rows = await presentationsOf(client, ids[key]);

    expect(rows).toHaveLength(1);
    expect(rows[0].monthly_capacity).toBe(expected);
  });

  it("leaves existing presentations untouched when the product already has one", async () => {
    const { client, ids } = await migratedCatalog();

    expect(await presentationsOf(client, ids.withPresentation)).toEqual([
      { name: "Caja x6", units: "6.0000", monthly_capacity: 10, markup: null },
    ]);
  });

  it("records the generated presentation in the change log", async () => {
    const { client, ids } = await migratedCatalog();

    const fields = await client`select c.field from public.changes c
      join public.presentations p on p.id::text = c.entity_id::text
      where p.product_id = ${ids.loaded} and c.entity_type = 'Presentation' order by c.field`;

    expect(fields.map((f) => f.field)).toEqual([
      "markupPercent", "monthlyCapacity", "name", "productId", "unitsPerPresentation",
    ]);
  });

  it.each([
    ["loaded", 120],
    ["zero", 0],
  ] as const)("records the %s capacity %s in the change log as the text the app writes", async (key, capacity) => {
    const { client, ids } = await migratedCatalog();

    const rows = await capacityChangesOf(client, ids[key]);

    expect(rows).toEqual([{ after: { value: canonicalChangeValue(capacity) }, kind: "string" }]);
  });

  it("records no capacity change when the product had none loaded", async () => {
    const { client, ids } = await migratedCatalog();

    expect(await capacityChangesOf(client, ids.notLoaded)).toEqual([]);
  });

  it("drops the product capacity column and keeps the analyst view without it", async () => {
    const { client } = await migratedCatalog();

    const columns = await client`select table_schema, column_name from information_schema.columns
      where table_name = 'products' and table_schema in ('public', 'analyst') and column_name = 'monthly_capacity'`;
    const [view] = await client`select to_regclass('analyst.products') as view`;

    expect(columns).toEqual([]);
    expect(view.view).not.toBeNull();
  });
});
