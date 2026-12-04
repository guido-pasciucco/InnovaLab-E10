import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import type { VerifiedUserId } from "@/lib/services/auth";
import { deleteProfileService } from "@/lib/services/profile";

const REQUIRED_KEYS = ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SECRET_KEY", "DATABASE_URL"] as const;
const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);
const SEED_PASSWORD = "User@1234";

export type SeedEnv = Record<(typeof REQUIRED_KEYS)[number], string>;

export function readEnv(): SeedEnv {
  const missing = REQUIRED_KEYS.filter((key) => !process.env[key]);
  if (missing.length > 0) throw new Error(`[seed] Missing env vars: ${missing.join(", ")}`);
  return Object.fromEntries(REQUIRED_KEYS.map((key) => [key, process.env[key]!])) as SeedEnv;
}

// A hosted target is refused unless --remote was passed, so a stray run
// against production cannot happen by accident.
export function assertTarget(env: SeedEnv): void {
  const hosts = [env.NEXT_PUBLIC_SUPABASE_URL, env.DATABASE_URL].map((url) => new URL(url).hostname);
  const remote = hosts.filter((host) => !LOCAL_HOSTS.has(host));
  console.log(`[seed] Target: ${[...new Set(hosts)].join(", ")}`);
  if (remote.length > 0 && !process.argv.includes("--remote")) {
    throw new Error(`[seed] ${remote.join(", ")} is not local. Pass --remote to seed it.`);
  }
}

// The Admin API bypasses RLS and manages auth users.
export function adminClient(env: SeedEnv): SupabaseClient {
  return createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

// The Admin API has no email filter, so this pages through the user list.
async function findUserIdByEmail(admin: SupabaseClient, email: string): Promise<string | undefined> {
  const perPage = 1000;
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
    if (error) throw new Error(`[seed] listUsers failed: ${error.message}`);
    const match = data.users.find((user) => user.email === email.toLowerCase());
    if (match) return match.id;
    if (data.users.length < perPage) return undefined;
  }
}

// Deletes the profile row too: `public.profiles` has no FK to `auth.users`.
// The profile cascades to the business, its products, the supplies, the
// supplier row and every link and invite that touches the account. The
// profile goes through the direct connection: on the hosted project
// `service_role` has no DELETE on `profiles` through the Data API.
async function deleteUser(admin: SupabaseClient, id: string): Promise<void> {
  await deleteProfileService(id as VerifiedUserId);
  const { error } = await admin.auth.admin.deleteUser(id);
  if (error && error.status !== 404) throw new Error(`[seed] deleteUser ${id} failed: ${error.message}`);
}

export async function deleteSeedUser(admin: SupabaseClient, email: string): Promise<void> {
  const existingId = await findUserIdByEmail(admin, email);
  if (existingId) await deleteUser(admin, existingId);
}

// Confirmed user; the `on_auth_user_created` trigger inserts its profile. The
// id returned here is the verified owner the domain services expect.
export async function createUser(
  admin: SupabaseClient,
  email: string,
  displayName: string,
): Promise<VerifiedUserId> {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: SEED_PASSWORD,
    email_confirm: true,
    user_metadata: { display_name: displayName },
  });
  if (error || !data.user) {
    throw new Error(`[seed] createUser ${email} failed: ${error?.message ?? "no user"}`);
  }
  return data.user.id as VerifiedUserId;
}
