"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { handleActionErrors } from "@/lib/errors/handle-action-errors";
import { safeNextPath } from "@/lib/safe-next-path";
import { signInWithGoogleService } from "@/lib/services/auth";
import { getSiteOrigin } from "@/lib/site-origin";
import { createRscSupabaseClient } from "@/lib/supabase/rsc";

const DEFAULT_NEXT = "/inicio";

// Action door for the "Continue with Google" button (login and signup). It
// must be a Server Action: signInWithOAuth writes the PKCE code verifier
// cookie, and /auth/callback needs it to exchange the code. The callback
// origin is resolved on the server (SITE_URL), never from client data, and
// `next` is sanitized again because the client sends it.
// On success redirect() sends the browser to Google; on failure
// handleActionErrors returns the error as state instead of throwing.
export const signInWithGoogle = handleActionErrors(async (next: unknown) => {
  const safeNext = safeNextPath(typeof next === "string" ? next : null, DEFAULT_NEXT);
  const redirectTo = `${getSiteOrigin(await headers())}/auth/callback?next=${encodeURIComponent(safeNext)}`;
  const { url } = await signInWithGoogleService(await createRscSupabaseClient(), redirectTo);
  redirect(url);
}, "AUTH_UNAVAILABLE");
