import { createInsertSchema, createSelectSchema } from "drizzle-zod";

import { changes } from "./table";

/**
 * Derived schemas for the append-only log. There is no public form contract:
 * rows are built by the use cases, never from client input.
 */
export const changeRowSchema = createSelectSchema(changes);
export const changeInsertSchema = createInsertSchema(changes);
