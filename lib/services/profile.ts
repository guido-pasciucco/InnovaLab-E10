import "server-only";
import type { VerifiedUserId } from "./auth";

import { eq } from "drizzle-orm";

import { getDrizzleClient, type Db } from "@/lib/db/client";
import { profiles } from "@/lib/db/profile/table";

/** Read-only profile data for the dashboard; null when the row is missing. */
export async function getProfileSummaryService(
  userId: VerifiedUserId,
  db: Db = getDrizzleClient(),
): Promise<{ displayName: string | null }> {
  const [profile] = await db
    .select({ displayName: profiles.displayName })
    .from(profiles)
    .where(eq(profiles.id, userId))
    .limit(1);

  return { displayName: profile?.displayName ?? null };
}

/**
 * Deletes the profile row; its business and everything under it cascade.
 * Goes through the direct connection because the hosted Data API grants
 * `service_role` no DELETE on `profiles`. Used by the seed; a missing row is
 * a no-op.
 */
export async function deleteProfileService(
  userId: VerifiedUserId,
  db: Db = getDrizzleClient(),
): Promise<void> {
  await db.delete(profiles).where(eq(profiles.id, userId));
}
