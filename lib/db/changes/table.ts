import { bigint, index, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

/**
 * Append-only change log (phase 1).
 *
 * Business tables remain the source of truth: `changes` is a derived record of
 * the values the user entered. Only `before` and `after` are jsonb because a
 * field value can be a string, number, boolean, null or a collection; every
 * query axis stays in a typed, indexed column.
 *
 * `user_id` is intentionally not a foreign key: history must survive the
 * deletion of the owner. Services still filter every read by the caller's id.
 * UPDATE and DELETE are rejected by a database trigger installed in a custom
 * migration, not by an application convention.
 */
/**
 * Scalar jsonb values are wrapped in an object on write. postgres-js already
 * parses jsonb; Drizzle parses a string value again, which turns "250" into
 * the number 250 and loses decimal precision. An object survives both edges.
 */
export type StoredChangeValue = { value: unknown };

export const changes = pgTable(
  "changes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    changeSetId: uuid("change_set_id").notNull(),
    userId: uuid("user_id").notNull(),
    // Nullable only for rows written before phase 2. Every new row carries the
    // business it belongs to, and replay reads only rows with this id set.
    businessId: uuid("business_id"),
    // Global monotonic order. A version marker is a sequence value, so two
    // saves that happen at the same millisecond still have a defined order.
    sequence: bigint("sequence", { mode: "number" }).generatedByDefaultAsIdentity().notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    field: text("field").notNull(),
    before: jsonb("before").$type<StoredChangeValue>(),
    after: jsonb("after").$type<StoredChangeValue>(),
    actorId: uuid("actor_id"),
    reason: text("reason"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
    requestId: text("request_id"),
    schemaVersion: integer("schema_version").notNull().default(1),
  },
  (table) => [
    index("changes_entity_idx").on(table.entityType, table.entityId, table.occurredAt.desc()),
    index("changes_time_idx").on(table.occurredAt.desc()),
    index("changes_set_idx").on(table.changeSetId),
    index("changes_user_idx").on(table.userId, table.occurredAt.desc()),
    // Replay reads a business's rows up to a version marker in sequence order.
    index("changes_business_sequence_idx").on(table.businessId, table.sequence),
  ],
);

export type Change = typeof changes.$inferSelect;
export type NewChange = typeof changes.$inferInsert;
