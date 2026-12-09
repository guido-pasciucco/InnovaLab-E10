import "server-only";

import { type EmailOtpType, type SupabaseClient } from "@supabase/supabase-js";
import {
  loginSchema,
  passwordResetRequestSchema,
  passwordUpdateSchema,
  signupSchema,
  verificationEmailSchema,
} from "@/lib/schemas/auth/auth";
import { AppError } from "@/lib/errors/app-error";
import { ERROR_CATALOG, type ErrorCode } from "@/lib/errors/catalog";

// Auth services throw on failure; the doors (handleRouteErrors /
// handleActionErrors) translate errors. Input is raw and unvalidated:
// validating here once covers every door that calls the service.

// Shape of the errors supabase-js returns (AuthError and subclasses).
// Read structurally so plain test doubles work too.
type SupabaseAuthFailure = { name?: string; code?: string; status?: number };

const RATE_LIMIT_CODES = new Set([
  "over_request_rate_limit",
  "over_sms_send_rate_limit",
]);

// Sending email is its own limit (the per-address cooldown plus the built-in
// provider's 2/hour cap) and the person needs a different message: wait or
// sign in with Google. Every other 429 keeps the generic code.
const EMAIL_RATE_LIMIT_CODE = "over_email_send_rate_limit";

// Failures that are not about the user's input: every service reports
// them the same way. Returns null for ordinary 4xx rejections.
function classifyInfrastructureFailure(error: SupabaseAuthFailure): ErrorCode | null {
  if (error.code === EMAIL_RATE_LIMIT_CODE) return "AUTH_EMAIL_RATE_LIMITED";
  if (error.status === 429 || (error.code && RATE_LIMIT_CODES.has(error.code))) {
    return "AUTH_RATE_LIMITED";
  }
  // No status or status 0 means the request never got an HTTP answer.
  if (!error.status || error.status >= 500) return "AUTH_UNAVAILABLE";
  return null;
}

// Maps a Supabase auth error to an AppError: infrastructure failures
// first, then per-service codes, then the service's generic fallback.
// The raw error travels as `cause`, so it reaches the log, never the client.
function toAuthAppError(
  error: SupabaseAuthFailure,
  fallback: ErrorCode,
  byCode: Partial<Record<string, ErrorCode>> = {},
): AppError {
  const code =
    classifyInfrastructureFailure(error) ?? (error.code ? byCode[error.code] : undefined) ?? fallback;
  return new AppError(code, undefined, { cause: error });
}

export async function loginService(
  client: SupabaseClient,
  input: unknown,
): Promise<Record<string, never>> {
  const credentials = loginSchema.parse(input);

  const { error } = await client.auth.signInWithPassword(credentials);

  if (error) {
    // Generic on purpose: wrong email and wrong password look the same.
    throw toAuthAppError(error, "AUTH_INVALID_CREDENTIALS", {
      email_not_confirmed: "AUTH_EMAIL_NOT_CONFIRMED",
    });
  }

  return {};
}

export async function signupService(
  client: SupabaseClient,
  input: unknown,
  // Where the confirmation email link lands once GoTrue verifies it.
  emailRedirectTo: string,
  // Extra user metadata kept until the email is confirmed (the supplier
  // signup stores its pending data here). Already validated by the caller.
  extraData: Record<string, unknown> = {},
): Promise<Record<string, never>> {
  const { email, password, displayName } = signupSchema.parse(input);

  const { data, error } = await client.auth.signUp({
    email,
    password,
    options: {
      // Empty name ("" after trim) means no display name at all.
      data: { ...extraData, display_name: displayName || undefined },
      emailRedirectTo,
    },
  });

  if (error) {
    // An existing email gets its own code so the user can go sign in. This
    // reveals that the account exists (account enumeration) by product choice.
    throw toAuthAppError(error, "AUTH_SIGNUP_FAILED", {
      user_already_exists: "AUTH_EMAIL_TAKEN",
    });
  }

  // With "Confirm email" on, Supabase protects against account enumeration by
  // answering 200 with a fake user whose identities list is empty instead of
  // the user_already_exists error, and it sends no email. Same outcome for
  // the person: the email already has an account, so it is reported the same
  // way instead of pretending a confirmation email was sent (#375).
  if (data?.user?.identities?.length === 0) {
    throw new AppError("AUTH_EMAIL_TAKEN");
  }

  return {};
}

export async function logoutService(
  client: SupabaseClient,
): Promise<Record<string, never>> {
  const { error } = await client.auth.signOut();

  if (error) {
    throw new AppError("AUTH_SIGNOUT_FAILED");
  }

  return {};
}

// A user id that Supabase Auth verified for the current request. The brand
// exists only at compile time: getSessionUserService (the one place that calls
// auth.getUser) is the only producer, and every owner-scoped service takes
// this type instead of a plain string. A door therefore cannot pass an id read
// from the input or any other string by accident; a deliberate cast still can,
// so code review keeps covering `as VerifiedUserId` (#124, ADR 03).
declare const verifiedUserIdBrand: unique symbol;
export type VerifiedUserId = string & { readonly [verifiedUserIdBrand]: true };

export type SessionUser = { id: VerifiedUserId; email: string | undefined };

export async function getSessionUserService(
  client: SupabaseClient,
): Promise<SessionUser> {
  const { data, error } = await client.auth.getUser();

  if (error || !data.user) {
    throw new AppError("UNAUTHORIZED");
  }

  // Expose only public fields, never the full Supabase user.
  return { id: data.user.id as VerifiedUserId, email: data.user.email };
}

// Sends the signup confirmation email again. Rate limits and outages are
// reported (the user needs to know to wait or retry); any other rejection
// (unknown or already confirmed address) is logged and answered with success
// so the screen cannot be used to probe which emails have an account.
export async function resendSignupConfirmationService(
  client: SupabaseClient,
  input: unknown,
  // Where the email link lands for the PKCE code exchange.
  emailRedirectTo: string,
): Promise<Record<string, never>> {
  const { email } = verificationEmailSchema.parse(input);

  const { error } = await client.auth.resend({ type: "signup", email, options: { emailRedirectTo } });

  if (error) {
    const code = classifyInfrastructureFailure(error);
    if (code) throw new AppError(code, undefined, { cause: error });
    console.warn("[AUTH_RESEND_REJECTED] Signup confirmation not resent", error);
  }

  return {};
}

export type EmailVerificationStatus = { confirmed: boolean };

// Re-reads the session to answer "did the email actually get confirmed?".
// No session is the normal case right after signup (the link may be opened
// in another tab), so it means "not confirmed yet", never success.
// A session whose email does not match the one being verified also counts
// as not confirmed: the screen must never claim a verification that did
// not happen for the shown address.
export async function getEmailVerificationStatusService(
  client: SupabaseClient,
  input: unknown,
): Promise<EmailVerificationStatus> {
  const { email } = verificationEmailSchema.parse(input);

  const { data, error } = await client.auth.getUser();

  if (error) {
    // Missing/expired session is expected here, not an outage: the user
    // may have confirmed the email in another browser.
    if (
      error.name === "AuthSessionMissingError" ||
      error.code === "session_not_found" ||
      error.code === "session_expired"
    ) {
      return { confirmed: false };
    }
    const code = classifyInfrastructureFailure(error);
    if (code) throw new AppError(code, undefined, { cause: error });
    return { confirmed: false };
  }

  if (!data.user) return { confirmed: false };

  const confirmedAt = data.user.email_confirmed_at ?? data.user.confirmed_at;
  const sameEmail = data.user.email?.trim().toLowerCase() === email.trim().toLowerCase();

  return { confirmed: Boolean(confirmedAt) && sameEmail };
}

export async function requestPasswordResetService(
  client: SupabaseClient,
  input: unknown,
  // Where the email link lands for the PKCE code exchange.
  redirectTo: string,
): Promise<Record<string, never>> {
  const { email } = passwordResetRequestSchema.parse(input);

  // Ordinary 4xx rejections are swallowed: answering success keeps this
  // endpoint from confirming whether an account exists, and they are logged
  // (never with the email) so outages stay visible. Infrastructure failures
  // bubble up because staying silent would claim an email was sent that never
  // left. AUTH_EMAIL_RATE_LIMITED is the one accepted exception: GoTrue only
  // reaches its mail limit after the account lookup (recover.go), so that 429
  // can tell an existing address apart. Accepted because signup already
  // reports an existing email by design (#375), and the alternative is the
  // false success this branch exists to avoid.
  const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo });

  if (error) {
    const code = classifyInfrastructureFailure(error);
    if (code) {
      const label = `[${code}] Password reset email not sent`;
      if (ERROR_CATALOG[code].logLevel === "error") console.error(label, error);
      else console.warn(label, error);
      throw new AppError(code, undefined, { cause: error });
    }
    console.warn("[AUTH_PASSWORD_RESET_REJECTED] Password reset email not sent", error);
  }

  return {};
}

export async function updatePasswordService(
  client: SupabaseClient,
  input: unknown,
): Promise<Record<string, never>> {
  const { password } = passwordUpdateSchema.parse(input);

  // Requires an active recovery session: the user identity comes from
  // the session cookies, never from client-sent ids.
  const { error } = await client.auth.updateUser({ password });

  if (error) {
    if (error.name === "AuthSessionMissingError" || error.code === "session_not_found" || error.code === "session_expired") {
      throw new AppError("AUTH_SESSION_MISSING", undefined, { cause: error });
    }
    throw toAuthAppError(error, "AUTH_PASSWORD_UPDATE_FAILED");
  }

  return {};
}

// Email link types GoTrue can put in a token-hash link.
const EMAIL_OTP_TYPES = new Set<string>(["signup", "invite", "magiclink", "recovery", "email_change", "email"]);

export type AuthLinkParams = {
  code?: string | null;
  tokenHash?: string | null;
  type?: string | null;
};

// Turns the params of an auth email link into a session (cookies are
// written through the client's cookie adapter). Supports both link
// formats: the PKCE `code` the default templates produce with
// @supabase/ssr, and `token_hash` + `type` from custom templates.
export async function confirmAuthLinkService(
  client: SupabaseClient,
  { code, tokenHash, type }: AuthLinkParams,
): Promise<Record<string, never>> {
  let result: { error: SupabaseAuthFailure | null };

  if (code) {
    result = await client.auth.exchangeCodeForSession(code);
  } else if (tokenHash && type && EMAIL_OTP_TYPES.has(type)) {
    result = await client.auth.verifyOtp({ token_hash: tokenHash, type: type as EmailOtpType });
  } else {
    throw new AppError("AUTH_LINK_INVALID");
  }

  if (result.error) {
    throw toAuthAppError(result.error, "AUTH_LINK_INVALID");
  }

  return {};
}

// Starts the Google sign in. Returns the provider URL the browser must go to;
// the PKCE code verifier is written through the client's cookie adapter, so
// the caller has to be a door that can set cookies (Server Action or Route
// Handler). Google sends the user back to Supabase, which then redirects to
// `redirectTo` with a `code` for exchangeOAuthCodeService.
export async function signInWithGoogleService(
  client: SupabaseClient,
  redirectTo: string,
): Promise<{ url: string }> {
  const { data, error } = await client.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo },
  });

  if (error) throw toAuthAppError(error, "AUTH_OAUTH_FAILED");
  if (!data?.url) throw new AppError("AUTH_OAUTH_FAILED");

  return { url: data.url };
}

// Turns the `code` the OAuth callback receives into a session. A missing code
// means the provider sent the user back without one (e.g. they cancelled).
export async function exchangeOAuthCodeService(
  client: SupabaseClient,
  code: string | null,
): Promise<Record<string, never>> {
  if (!code) throw new AppError("AUTH_OAUTH_FAILED");

  const { error } = await client.auth.exchangeCodeForSession(code);
  if (error) throw toAuthAppError(error, "AUTH_OAUTH_FAILED");

  return {};
}
