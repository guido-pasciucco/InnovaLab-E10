import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { eq } from "drizzle-orm";

import { businesses } from "@/lib/db/business/table";
import { getDrizzleClient, type Db } from "@/lib/db/client";
import { profiles } from "@/lib/db/profile/table";

import {
  createUser,
  deleteUser,
  type CreatedUser,
} from "../../tests/support/factories/user";
import { loadTestEnv } from "../../tests/support/test-env";
import { getOrCreateDefaultBusiness } from "./calculations";
import { deleteProfileService } from "./profile";

// Integration tests against the local Supabase stack. One pool per file.

let db: Db;
const users: CreatedUser[] = [];

beforeAll(() => {
  process.env.DATABASE_URL = loadTestEnv().DATABASE_URL;
  globalThis.__drizzleClient = undefined;
  db = getDrizzleClient();
});

afterAll(async () => {
  try {
    if (db) await db.$client.end();
  } finally {
    globalThis.__drizzleClient = undefined;
  }
});

afterEach(async () => {
  await Promise.all(users.map((user) => deleteUser(user.id)));
  users.length = 0;
});

describe("deleteProfileService", () => {
  it("deletes the profile and cascades its business", async () => {
    const user = await createUser();
    users.push(user);
    await db.transaction((tx) => getOrCreateDefaultBusiness(tx, user.id));

    await deleteProfileService(user.id, db);

    const profileRows = await db.select().from(profiles).where(eq(profiles.id, user.id));
    const businessRows = await db
      .select()
      .from(businesses)
      .where(eq(businesses.ownerUserId, user.id));
    expect(profileRows).toHaveLength(0);
    expect(businessRows).toHaveLength(0);
  });

  it("does nothing when the profile is already gone", async () => {
    const user = await createUser();
    users.push(user);
    await deleteProfileService(user.id, db);

    await expect(deleteProfileService(user.id, db)).resolves.toBeUndefined();
  });
});
