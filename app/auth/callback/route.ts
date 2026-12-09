import { type NextRequest } from "next/server";
import { redirect, unstable_rethrow } from "next/navigation";
import { toAppError } from "@/lib/errors/app-error";
import { type ErrorCode } from "@/lib/errors/catalog";
import { exchangeOAuthCodeService } from "@/lib/services/auth";
import { safeNextPath } from "@/lib/safe-next-path";
import { createRscSupabaseClient } from "@/lib/supabase/rsc";

const DEFAULT_NEXT = "/inicio";

// Landing route of the Google sign in. Supabase sends the user here with a
// PKCE `code` once Google approves; exchanging it writes the session cookies
// onto this response, then the user continues to `next`. `next` is sanitized
// so the callback can never bounce the user to another site. On failure (the
// user cancelled, the code expired, Supabase is down) the user goes back to
// /login, which reads the error code to explain what happened.
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const next = safeNextPath(searchParams.get("next"), DEFAULT_NEXT);

  let failure: ErrorCode | null = null;
  try {
    await exchangeOAuthCodeService(await createRscSupabaseClient(), searchParams.get("code"));
  } catch (err) {
    unstable_rethrow(err);
    // toAppError logs it; unknown throws (e.g. missing env) become AUTH_UNAVAILABLE.
    failure = toAppError(err, "AUTH_UNAVAILABLE").code;
  }

  // redirect() throws, so it stays outside the try.
  if (failure) redirect(`/login?error=${failure}&next=${encodeURIComponent(next)}`);
  redirect(next);
}
