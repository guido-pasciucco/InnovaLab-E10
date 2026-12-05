import type { Db } from "@/lib/db/client";
import type { VerifiedUserId } from "@/lib/services/auth";
import { getOrCreateDefaultBusiness } from "@/lib/services/calculations";

// Supplies belong to a business. Tests that insert a supply directly resolve
// the same business the services would use for that user.
export async function defaultBusinessId(db: Db, userId: string): Promise<string> {
  const business = await db.transaction((tx) =>
    getOrCreateDefaultBusiness(tx, userId as VerifiedUserId),
  );
  return business.id;
}
