import { sql } from "drizzle-orm";
import { check, index, numeric, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

import { profiles } from "../profile/table";
import type { SupplyKind } from "@/lib/schemas/supplies/fields";

// Server-side persistence: real table modeled from the supply catalog domain.
// Consumed only by lib/services through getDrizzleClient(); never imported by
// domain code (lib/calc, lib/money) or client code.
// Table names are snake_case in Postgres while fields stay camelCase in
// TypeScript, per the official Drizzle docs.
//
// Numeric columns map to `string` in TypeScript (never float), so no rounding
// leaks into the domain. Conversion to the pure domain happens at the
// application boundary (see AGENTS.md).
//
// `kind` separates insumos from packaging without a second table: both are
// supplies and share the same form, the difference is presentational.
// `purchase_unit` is a unit of the catalog (lib/schemas/supplies/units.ts) and
// is stored as entered. Its minimum unit and conversion factor are never
// stored: they are derived from the catalog when needed (25 kg → 25 × 1000 =
// 25.000 g; the cost per g is purchase_price / 25.000, lib/calc/supplyCost.ts).
// ---------------------------------------------------------------------------

export const supplies = pgTable("supplies", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => profiles.id, { onDelete: "cascade" }),
  // The business that owns this supply. Services scope every read and write by
  // it, never by user_id, which only survives until a follow-up migration
  // drops it. The FK (ON DELETE CASCADE) lives in the custom migration
  // 20261204170426_supplies_business_id.sql: lib/db/business/table.ts already
  // imports this file, so referencing `businesses` here would close a cycle.
  // `drizzle-kit push` does not know that FK and would drop it: use migrations.
  businessId: uuid("business_id").notNull(),
  kind: text("kind").$type<SupplyKind>().notNull().default("supply"),
  name: text("name").notNull(),
  purchasePrice: numeric("purchase_price", { precision: 12, scale: 2 }).notNull(),
  purchaseQuantity: numeric("purchase_quantity", { precision: 14, scale: 4 })
    .notNull()
    .default("1"),
  purchaseUnit: text("purchase_unit").notNull().default("unidad"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
}, (table) => [
  // Second net for the field rules: the engine divides by this value.
  check("supplies_purchase_quantity_positive", sql`${table.purchaseQuantity} > 0`),
  check("supplies_kind_valid", sql`${table.kind} in ('supply', 'packaging')`),
  index("supplies_business_id_idx").on(table.businessId),
  // Paginated reads scope by the owning business and order by (created_at,
  // id). The composite index covers both so offset/limit does not sort the
  // whole table.
  index("supplies_business_created_idx").on(table.businessId, table.createdAt, table.id),
]);

// Single source of truth: row types are inferred from the table definitions,
// so there is no hand-written entity interface to keep in sync.
export type Supply = typeof supplies.$inferSelect;
export type NewSupply = typeof supplies.$inferInsert;
