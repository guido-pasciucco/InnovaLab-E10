import "server-only";

import { sql, type SQL } from "drizzle-orm";

import { businesses } from "@/lib/db/business/table";
import { supplies } from "@/lib/db/supplies/table";
import type { VerifiedUserId } from "./auth";

/**
 * Supplies belong to a business, and the caller owns them through it. Every
 * service scopes supplies with this condition instead of `supplies.user_id`,
 * which only survives until a follow-up migration drops it.
 */
export function suppliesOwnedBy(userId: VerifiedUserId): SQL {
  return sql`${supplies.businessId} in (select ${businesses.id} from ${businesses} where ${businesses.ownerUserId} = ${userId})`;
}
