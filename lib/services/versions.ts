import "server-only";

import { and, desc, eq, max, sql } from "drizzle-orm";

import { businesses } from "@/lib/db/business/table";
import { getDrizzleClient, type Db } from "@/lib/db/client";
import { versions, type Version } from "@/lib/db/versions/table";
import { AppError } from "@/lib/errors/app-error";
import type { VerifiedUserId } from "./auth";
import type { Tx } from "./calculations";
import {
  currentBusinessSequence,
  reconstructBusinessState,
  type ReconstructedBusinessState,
} from "./reconstruct-business-state";

/**
 * Saved versions are markers into the change log. Generation is manual and
 * serialized per business: `recordChanges` takes the same advisory lock and
 * holds it until the save commits, so a version requested while a save is
 * logging its changes is rejected instead of capturing half of them.
 *
 * The lock is taken when the save logs, which is usually its last write. A
 * version requested earlier in the save is not rejected: it marks the state
 * before that save. Both outcomes are consistent because a version is rebuilt
 * from the log, never from the business tables.
 */

export type VersionDetail = {
  version: Version;
  state: ReconstructedBusinessState;
};

async function assertOwnedBusiness(tx: Db | Tx, userId: VerifiedUserId, businessId: string) {
  const [owned] = await tx
    .select({ id: businesses.id })
    .from(businesses)
    .where(and(eq(businesses.id, businessId), eq(businesses.ownerUserId, userId)))
    .limit(1);
  if (!owned) throw new AppError("UNAUTHORIZED");
}

export async function createVersionService(
  userId: VerifiedUserId,
  businessId: string,
  db: Db = getDrizzleClient(),
): Promise<Version> {
  return db.transaction(async (tx) => {
    await assertOwnedBusiness(tx, userId, businessId);

    const [lock] = await tx.execute(
      sql`select pg_try_advisory_xact_lock(hashtextextended(${'business:' + businessId}, 0)) as acquired`,
    );
    if (lock?.acquired !== true) throw new AppError("VERSION_BUSY");

    const [last] = await tx
      .select({ number: max(versions.number) })
      .from(versions)
      .where(eq(versions.businessId, businessId));
    const markerSequence = await currentBusinessSequence(tx, userId, businessId);

    const [created] = await tx
      .insert(versions)
      .values({
        userId,
        businessId,
        number: (last?.number ?? 0) + 1,
        markerSequence,
      })
      .returning();

    if (!created) throw new AppError("INTERNAL", undefined, { cause: "version insert" });
    return created;
  });
}

export async function listVersionsService(
  userId: VerifiedUserId,
  businessId: string,
  db: Db = getDrizzleClient(),
): Promise<Version[]> {
  return db
    .select()
    .from(versions)
    .where(and(eq(versions.userId, userId), eq(versions.businessId, businessId)))
    .orderBy(desc(versions.number));
}

export async function getVersionService(
  userId: VerifiedUserId,
  businessId: string,
  versionId: string,
  db: Db = getDrizzleClient(),
): Promise<VersionDetail | null> {
  const [version] = await db
    .select()
    .from(versions)
    .where(
      and(
        eq(versions.id, versionId),
        eq(versions.businessId, businessId),
        eq(versions.userId, userId),
      ),
    )
    .limit(1);
  if (!version) return null;

  return {
    version,
    state: await reconstructBusinessState(db, userId, businessId, version.markerSequence),
  };
}
