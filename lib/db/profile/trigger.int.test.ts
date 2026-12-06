import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { deleteUser } from "@/tests/support/factories/user";
import { adminClient } from "@/tests/support/supabase";

// The `on_auth_user_created` trigger mirrors every new auth user into
// public.profiles. Email signup sends the name as `display_name`; Google
// sends `full_name` / `name`, so the trigger falls back to them.

const created: string[] = [];

async function createAuthUser(userMetadata: Record<string, string>): Promise<string> {
  const { data, error } = await adminClient().auth.admin.createUser({
    email: `profile-trigger-${randomUUID()}@example.test`,
    email_confirm: true,
    user_metadata: userMetadata,
  });
  if (error || !data.user) throw new Error(`[test] createUser failed: ${error?.message ?? "no user"}`);
  created.push(data.user.id);
  return data.user.id;
}

async function displayNameOf(id: string): Promise<string | null> {
  const { data, error } = await adminClient().from("profiles").select("display_name").eq("id", id).single();
  if (error) throw new Error(`[test] reading profile failed: ${error.message}`);
  return data.display_name;
}

describe("handle_new_user", () => {
  afterEach(async () => {
    const results = await Promise.allSettled(created.map((id) => deleteUser(id)));
    created.length = 0;
    const failures = results.filter((r) => r.status === "rejected");
    if (failures.length > 0) throw new AggregateError(failures.map((f) => f.reason), "cleanup failed");
  });

  it.each([
    ["display_name from the email signup", { display_name: "Ana Pérez" }, "Ana Pérez"],
    ["full_name from Google", { full_name: "Luis Gómez", name: "Luis" }, "Luis Gómez"],
    ["name when full_name is missing", { name: "Sofía" }, "Sofía"],
    ["display_name over the Google names", { display_name: "Ana", full_name: "Ana Pérez" }, "Ana"],
  ])("stores %s as the profile name", async (_label, metadata, expected) => {
    const id = await createAuthUser(metadata);

    const name = await displayNameOf(id);

    expect(name).toBe(expected);
  });

  it("leaves the name empty when the metadata has none", async () => {
    const id = await createAuthUser({});

    const name = await displayNameOf(id);

    expect(name).toBeNull();
  });
});
