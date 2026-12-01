import { bigint, index, integer, pgTable, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { businesses } from "../business/table";

/**
 * A saved version of a business. It stores only a marker into the change log;
 * the values and the results are derived when the version is read, so nothing
 * here duplicates the business tables.
 */
export const versions = pgTable(
  "versions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    // Not a foreign key: history must survive the deletion of the owner.
    userId: uuid("user_id").notNull(),
    number: integer("number").notNull(),
    markerSequence: bigint("marker_sequence", { mode: "number" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("versions_business_number_uq").on(table.businessId, table.number),
    index("versions_business_idx").on(table.businessId, table.createdAt.desc()),
  ],
);

export type Version = typeof versions.$inferSelect;
export type NewVersion = typeof versions.$inferInsert;
