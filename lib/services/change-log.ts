import "server-only";

import { randomUUID } from "node:crypto";

import { and, desc, eq, gte, lt, sql } from "drizzle-orm";

import { changes, type StoredChangeValue } from "@/lib/db/changes/table";
import { getDrizzleClient, type Db } from "@/lib/db/client";
import type { VerifiedUserId } from "./auth";
import type { Tx } from "./calculations";
import { buildChangeRows, type BuildChangeRowsInput } from "./change-log-diff";

export type { CollectionChangeSpec } from "./change-log-diff";

type RecordChangesInput = Omit<BuildChangeRowsInput, "changeSetId" | "userId"> & {
  changeSetId?: string;
};

/**
 * Writes the diff of one confirmed save inside the caller's transaction.
 * The caller owns the transaction so the business row and its history either
 * both commit or both roll back. No rows are written when nothing changed.
 */
export async function recordChanges(
  tx: Tx,
  userId: VerifiedUserId,
  input: RecordChangesInput,
): Promise<void> {
  // Every logged write holds this transaction-scoped lock, so a version can
  // detect an in-flight save with a non-blocking try-lock on the same key.
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${'business:' + input.businessId}, 0))`,
  );

  const rows = buildChangeRows({
    ...input,
    userId,
    changeSetId: input.changeSetId ?? randomUUID(),
  });

  if (rows.length === 0) return;

  const storedRows = rows.map((row) => ({
    ...row,
    before: row.before === null ? null : { value: row.before },
    after: row.after === null ? null : { value: row.after },
  }));

  await tx.insert(changes).values(storedRows);
}

function decodeStoredValues<
  T extends { before: StoredChangeValue | null; after: StoredChangeValue | null },
>(row: T) {
  return {
    ...row,
    before: row.before?.value ?? null,
    after: row.after?.value ?? null,
  };
}

export async function getEntityChanges(
  db: Db,
  userId: VerifiedUserId,
  entityType: string,
  entityId: string,
) {
  const rows = await db
    .select()
    .from(changes)
    .where(
      and(
        eq(changes.userId, userId),
        eq(changes.entityType, entityType),
        eq(changes.entityId, entityId),
      ),
    )
    .orderBy(desc(changes.occurredAt));

  return rows.map(decodeStoredValues);
}

export async function getChangesInRange(
  db: Db,
  userId: VerifiedUserId,
  from: Date,
  to: Date,
) {
  const rows = await db
    .select()
    .from(changes)
    .where(
      and(eq(changes.userId, userId), gte(changes.occurredAt, from), lt(changes.occurredAt, to)),
    )
    .orderBy(changes.occurredAt);

  return rows.map(decodeStoredValues);
}

// Door for read-only screens: the caller passes the period bounds and the
// service owns the database connection, as with every other service.
export async function listChangesInRangeService(
  userId: VerifiedUserId,
  from: Date,
  to: Date,
  db: Db = getDrizzleClient(),
) {
  return getChangesInRange(db, userId, from, to);
}

export async function getChangesByActor(
  db: Db,
  userId: VerifiedUserId,
  actorId: string,
) {
  const rows = await db
    .select()
    .from(changes)
    .where(and(eq(changes.userId, userId), eq(changes.actorId, actorId)))
    .orderBy(desc(changes.occurredAt));

  return rows.map(decodeStoredValues);
}
