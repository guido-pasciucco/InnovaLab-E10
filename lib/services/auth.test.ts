import { afterEach, describe, expect, it, vi } from "vitest";
import { type SupabaseClient } from "@supabase/supabase-js";
import { AppError } from "@/lib/errors/app-error";
import { fakerES as faker } from "@faker-js/faker";
import {
  confirmAuthLinkService,
  exchangeOAuthCodeService,
  getEmailVerificationStatusService,
  getSessionUserService,
  loginService,
  logoutService,
  requestPasswordResetService,
  resendSignupConfirmationService,
  signInWithGoogleService,
  signupService,
  updatePasswordService,
} from "./auth";

function clientWith(signIn: () => Promise<unknown>) {
  return { auth: { signInWithPassword: vi.fn(signIn) } } as unknown as SupabaseClient;
}

// Generated once per file: only needs to satisfy the min-length rule.
const FAKE_PASSWORD = faker.internet.password({ length: 16 });
const NEW_FAKE_PASSWORD = faker.internet.password({ length: 16 });

const valid = { email: "a@b.com", password: FAKE_PASSWORD };

describe("loginService", () => {
  it("resolves on successful sign in", async () => {
    const client = clientWith(async () => ({ error: null }));
    await expect(loginService(client, valid)).resolves.toEqual({});
  });

  it("throws a ZodError for invalid input without calling Supabase", async () => {
    const client = clientWith(async () => ({ error: null }));
    await expect(loginService(client, { email: "nope" })).rejects.toMatchObject({ name: "ZodError" });
    expect(client.auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it("throws AUTH_INVALID_CREDENTIALS when Supabase rejects the credentials", async () => {
    const client = clientWith(async () => ({
      error: { message: "Invalid login credentials", code: "invalid_credentials", status: 400 },
    }));
    await expect(loginService(client, valid)).rejects.toEqual(new AppError("AUTH_INVALID_CREDENTIALS"));
  });

  it("throws AUTH_EMAIL_NOT_CONFIRMED when the account is not confirmed yet", async () => {
    const client = clientWith(async () => ({
      error: { message: "Email not confirmed", code: "email_not_confirmed", status: 400 },
    }));
    await expect(loginService(client, valid)).rejects.toMatchObject({ code: "AUTH_EMAIL_NOT_CONFIRMED" });
  });

  it.each([
    ["HTTP 429", { message: "Too many", status: 429 }],
    ["over_request_rate_limit", { message: "Too many", code: "over_request_rate_limit", status: 400 }],
    ["over_sms_send_rate_limit", { message: "Too many", code: "over_sms_send_rate_limit", status: 429 }],
  ])("throws AUTH_RATE_LIMITED on a rate limit (%s)", async (_label, error) => {
    const client = clientWith(async () => ({ error }));
    await expect(loginService(client, valid)).rejects.toMatchObject({ code: "AUTH_RATE_LIMITED" });
  });

  it.each([
    ["an upstream 5xx", { message: "Bad gateway", status: 502 }],
    ["a network failure (status 0)", { message: "fetch failed", name: "AuthRetryableFetchError", status: 0 }],
  ])("throws AUTH_UNAVAILABLE on %s", async (_label, error) => {
    const client = clientWith(async () => ({ error }));
    await expect(loginService(client, valid)).rejects.toMatchObject({ code: "AUTH_UNAVAILABLE" });
  });

  it("lets infrastructure errors bubble up untouched", async () => {
    const boom = new Error("network");
    const client = clientWith(async () => {
      throw boom;
    });
    await expect(loginService(client, valid)).rejects.toBe(boom);
  });
});

function authClient(auth: Record<string, () => Promise<unknown>>) {
  const mocked = Object.fromEntries(Object.entries(auth).map(([k, fn]) => [k, vi.fn(fn)]));
  return { auth: mocked } as unknown as SupabaseClient;
}

describe("signupService", () => {
  const REDIRECT_TO = "http://127.0.0.1:3000/login";
  const input = { email: "a@b.com", password: FAKE_PASSWORD, displayName: " Ana " };

  it("signs up with a trimmed display name", async () => {
    const client = authClient({ signUp: async () => ({ error: null }) });
    await expect(signupService(client, input, REDIRECT_TO)).resolves.toEqual({});
    expect(client.auth.signUp).toHaveBeenCalledWith({
      email: "a@b.com",
      password: FAKE_PASSWORD,
      options: { data: { display_name: "Ana" }, emailRedirectTo: REDIRECT_TO },
    });
  });

  it("throws a ZodError for invalid input", async () => {
    const client = authClient({ signUp: async () => ({ error: null }) });
    await expect(signupService(client, { email: "a@b.com" }, REDIRECT_TO)).rejects.toMatchObject({ name: "ZodError" });
  });

  it("throws AUTH_EMAIL_TAKEN when the email already has an account", async () => {
    const client = authClient({
      signUp: async () => ({ error: { message: "User already registered", code: "user_already_exists", status: 422 } }),
    });
    await expect(signupService(client, input, REDIRECT_TO)).rejects.toMatchObject({ code: "AUTH_EMAIL_TAKEN" });
  });

  // With Confirm email on, Supabase answers 200 with a fake user whose
  // identities list is empty instead of rejecting an existing email
  // (#375, account enumeration protection).
  it("throws AUTH_EMAIL_TAKEN when the provider answers with an obfuscated user", async () => {
    const client = authClient({
      signUp: async () => ({ data: { user: { identities: [] }, session: null }, error: null }),
    });

    await expect(signupService(client, input, REDIRECT_TO)).rejects.toMatchObject({ code: "AUTH_EMAIL_TAKEN" });
  });

  // The discriminator is the empty list, never the absence of the field:
  // a real new signup carries its email identity.
  it("resolves when the new user carries an email identity", async () => {
    const client = authClient({
      signUp: async () => ({
        data: { user: { identities: [{ id: "i1", provider: "email" }] }, session: null },
        error: null,
      }),
    });

    await expect(signupService(client, input, REDIRECT_TO)).resolves.toEqual({});
  });

  it("resolves when the provider omits identities altogether", async () => {
    const client = authClient({ signUp: async () => ({ data: { user: {} }, error: null }) });

    await expect(signupService(client, input, REDIRECT_TO)).resolves.toEqual({});
  });

  it("throws AUTH_SIGNUP_FAILED for any other rejection", async () => {
    const client = authClient({
      signUp: async () => ({ error: { message: "Weak password", code: "weak_password", status: 422 } }),
    });
    await expect(signupService(client, input, REDIRECT_TO)).rejects.toEqual(new AppError("AUTH_SIGNUP_FAILED"));
  });

  it("throws AUTH_EMAIL_RATE_LIMITED when Supabase caps the confirmation emails", async () => {
    const client = authClient({
      signUp: async () => ({ error: { message: "Rate limit", code: "over_email_send_rate_limit", status: 429 } }),
    });
    await expect(signupService(client, input, REDIRECT_TO)).rejects.toMatchObject({ code: "AUTH_EMAIL_RATE_LIMITED" });
  });

  it("throws AUTH_UNAVAILABLE when Supabase is down", async () => {
    const client = authClient({ signUp: async () => ({ error: { message: "Service unavailable", status: 503 } }) });
    await expect(signupService(client, input, REDIRECT_TO)).rejects.toMatchObject({ code: "AUTH_UNAVAILABLE" });
  });

  it("sends no display name instead of an empty string when the display name is blank", async () => {
    const client = authClient({ signUp: async () => ({ error: null }) });
    await signupService(client, { email: "a@b.com", password: FAKE_PASSWORD, displayName: "  " }, REDIRECT_TO);
    expect(client.auth.signUp).toHaveBeenCalledWith({
      email: "a@b.com",
      password: FAKE_PASSWORD,
      options: { data: { display_name: undefined }, emailRedirectTo: REDIRECT_TO },
    });
  });
});

describe("logoutService", () => {
  it("resolves when sign out succeeds", async () => {
    const client = authClient({ signOut: async () => ({ error: null }) });
    await expect(logoutService(client)).resolves.toEqual({});
  });

  it("throws AUTH_SIGNOUT_FAILED when Supabase fails", async () => {
    const client = authClient({ signOut: async () => ({ error: { message: "x" } }) });
    await expect(logoutService(client)).rejects.toEqual(new AppError("AUTH_SIGNOUT_FAILED"));
  });
});

describe("getSessionUserService", () => {
  it("returns only the public user fields", async () => {
    const client = authClient({
      getUser: async () => ({ data: { user: { id: "u1", email: "a@b.com", role: "x" } }, error: null }),
    });
    await expect(getSessionUserService(client)).resolves.toEqual({ id: "u1", email: "a@b.com" });
  });

  it("throws UNAUTHORIZED when there is no user", async () => {
    const client = authClient({ getUser: async () => ({ data: { user: null }, error: null }) });
    await expect(getSessionUserService(client)).rejects.toEqual(new AppError("UNAUTHORIZED"));
  });

  it("throws UNAUTHORIZED when Supabase returns an error", async () => {
    const client = authClient({ getUser: async () => ({ data: { user: null }, error: { message: "jwt" } }) });
    await expect(getSessionUserService(client)).rejects.toEqual(new AppError("UNAUTHORIZED"));
  });
});

describe("resendSignupConfirmationService", () => {
  const REDIRECT_TO = "http://127.0.0.1:3000/auth/confirm?next=/auth/account-created";

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("resends the signup email with the given redirect", async () => {
    const client = authClient({ resend: async () => ({ error: null }) });
    await expect(resendSignupConfirmationService(client, { email: "a@b.com" }, REDIRECT_TO)).resolves.toEqual({});
    expect(client.auth.resend).toHaveBeenCalledWith({
      type: "signup",
      email: "a@b.com",
      options: { emailRedirectTo: REDIRECT_TO },
    });
  });

  it("throws AUTH_EMAIL_RATE_LIMITED when Supabase limits the sends", async () => {
    const client = authClient({
      resend: async () => ({ error: { message: "Rate limit", code: "over_email_send_rate_limit", status: 429 } }),
    });
    await expect(resendSignupConfirmationService(client, { email: "a@b.com" }, REDIRECT_TO)).rejects.toMatchObject({
      code: "AUTH_EMAIL_RATE_LIMITED",
    });
  });

  it("throws AUTH_UNAVAILABLE when Supabase is down", async () => {
    const client = authClient({ resend: async () => ({ error: { message: "Service unavailable", status: 503 } }) });
    await expect(resendSignupConfirmationService(client, { email: "a@b.com" }, REDIRECT_TO)).rejects.toMatchObject({
      code: "AUTH_UNAVAILABLE",
    });
  });

  it("resolves when Supabase rejects the address, to prevent account enumeration", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const client = authClient({ resend: async () => ({ error: { message: "not found", status: 400 } }) });
    await expect(resendSignupConfirmationService(client, { email: "a@b.com" }, REDIRECT_TO)).resolves.toEqual({});
    expect(JSON.stringify(warn.mock.calls)).not.toContain("a@b.com");
  });

  it("throws a ZodError for an invalid email without calling Supabase", async () => {
    const client = authClient({ resend: async () => ({ error: null }) });
    await expect(resendSignupConfirmationService(client, { email: "nope" }, REDIRECT_TO)).rejects.toMatchObject({
      name: "ZodError",
    });
    expect(client.auth.resend).not.toHaveBeenCalled();
  });
});

describe("getEmailVerificationStatusService", () => {
  it("confirms a verified session whose email matches", async () => {
    const client = authClient({
      getUser: async () => ({
        data: { user: { email: "a@b.com", email_confirmed_at: "2026-10-31T12:00:00Z" } },
        error: null,
      }),
    });
    await expect(getEmailVerificationStatusService(client, { email: "A@B.com" })).resolves.toEqual({
      confirmed: true,
    });
  });

  it("falls back to the legacy confirmed_at field", async () => {
    const client = authClient({
      getUser: async () => ({
        data: { user: { email: "a@b.com", confirmed_at: "2026-10-31T12:00:00Z" } },
        error: null,
      }),
    });
    await expect(getEmailVerificationStatusService(client, { email: "a@b.com" })).resolves.toEqual({
      confirmed: true,
    });
  });

  it("does not confirm when the email is not verified yet", async () => {
    const client = authClient({
      getUser: async () => ({ data: { user: { email: "a@b.com" } }, error: null }),
    });
    await expect(getEmailVerificationStatusService(client, { email: "a@b.com" })).resolves.toEqual({
      confirmed: false,
    });
  });

  it("does not confirm a session for a different email", async () => {
    const client = authClient({
      getUser: async () => ({
        data: { user: { email: "other@b.com", email_confirmed_at: "2026-10-31T12:00:00Z" } },
        error: null,
      }),
    });
    await expect(getEmailVerificationStatusService(client, { email: "a@b.com" })).resolves.toEqual({
      confirmed: false,
    });
  });

  it("returns not confirmed when there is no session", async () => {
    const client = authClient({
      getUser: async () => ({
        data: { user: null },
        // No status: the session-missing special case must win over the
        // generic "no status means outage" classification.
        error: { message: "Auth session missing!", name: "AuthSessionMissingError" },
      }),
    });
    await expect(getEmailVerificationStatusService(client, { email: "a@b.com" })).resolves.toEqual({
      confirmed: false,
    });
  });

  it("throws AUTH_UNAVAILABLE when the session cannot be read because Supabase is down", async () => {
    const client = authClient({
      getUser: async () => ({
        data: { user: null },
        error: { message: "Bad gateway", status: 502 },
      }),
    });
    await expect(getEmailVerificationStatusService(client, { email: "a@b.com" })).rejects.toMatchObject({
      code: "AUTH_UNAVAILABLE",
    });
  });

  it("throws a ZodError for an invalid email without calling Supabase", async () => {
    const client = authClient({ getUser: async () => ({ data: { user: null }, error: null }) });
    await expect(getEmailVerificationStatusService(client, { email: "nope" })).rejects.toMatchObject({
      name: "ZodError",
    });
    expect(client.auth.getUser).not.toHaveBeenCalled();
  });

  it("lets unexpected failures bubble up untouched", async () => {
    const boom = new Error("network");
    const client = authClient({
      getUser: async () => {
        throw boom;
      },
    });
    await expect(getEmailVerificationStatusService(client, { email: "a@b.com" })).rejects.toBe(boom);
  });
});

describe("requestPasswordResetService", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("sends the reset email with the given redirect", async () => {
    const client = authClient({ resetPasswordForEmail: async () => ({ error: null }) });
    await expect(
      requestPasswordResetService(client, { email: "a@b.com" }, "https://app.test/update-password"),
    ).resolves.toEqual({});
    expect(client.auth.resetPasswordForEmail).toHaveBeenCalledWith("a@b.com", {
      redirectTo: "https://app.test/update-password",
    });
  });

  it("resolves even when Supabase fails, to prevent account enumeration", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    const client = authClient({ resetPasswordForEmail: async () => ({ error: { message: "not found", status: 400 } }) });
    await expect(requestPasswordResetService(client, { email: "a@b.com" }, "/x")).resolves.toEqual({});
  });

  it("throws AUTH_UNAVAILABLE and logs it without the email when Supabase is down", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const supabaseError = { message: "Service unavailable", status: 503 };
    const client = authClient({ resetPasswordForEmail: async () => ({ error: supabaseError }) });

    await expect(requestPasswordResetService(client, { email: "a@b.com" }, "/x")).rejects.toMatchObject({
      code: "AUTH_UNAVAILABLE",
    });

    const calls = [...error.mock.calls, ...warn.mock.calls];
    expect(calls).toContainEqual([expect.stringContaining("AUTH_UNAVAILABLE"), supabaseError]);
    expect(JSON.stringify(calls)).not.toContain("a@b.com");
  });

  it("throws AUTH_EMAIL_RATE_LIMITED when the email service is rate limited", async () => {
    const client = authClient({
      resetPasswordForEmail: async () => ({
        error: { message: "email rate limit exceeded", code: "over_email_send_rate_limit", status: 429 },
      }),
    });

    await expect(requestPasswordResetService(client, { email: "a@b.com" }, "/x")).rejects.toMatchObject({
      code: "AUTH_EMAIL_RATE_LIMITED",
    });
  });

  it("throws a ZodError for an invalid email", async () => {
    const client = authClient({ resetPasswordForEmail: async () => ({ error: null }) });
    await expect(requestPasswordResetService(client, { email: "nope" }, "/x")).rejects.toMatchObject({
      name: "ZodError",
    });
  });
});

describe("updatePasswordService", () => {
  it("updates the password of the session user", async () => {
    const client = authClient({ updateUser: async () => ({ error: null }) });
    await expect(updatePasswordService(client, { password: NEW_FAKE_PASSWORD })).resolves.toEqual({});
    expect(client.auth.updateUser).toHaveBeenCalledWith({ password: NEW_FAKE_PASSWORD });
  });

  it("throws a ZodError for a short password", async () => {
    const client = authClient({ updateUser: async () => ({ error: null }) });
    await expect(updatePasswordService(client, { password: "123" })).rejects.toMatchObject({ name: "ZodError" });
  });

  it.each([
    ["weak_password", "Password is too weak"],
    ["same_password", "New password should be different"],
  ])("throws AUTH_PASSWORD_UPDATE_FAILED when Supabase rejects the password (%s)", async (code, message) => {
    const client = authClient({ updateUser: async () => ({ error: { message, code, status: 422 } }) });
    await expect(updatePasswordService(client, { password: NEW_FAKE_PASSWORD })).rejects.toMatchObject({
      code: "AUTH_PASSWORD_UPDATE_FAILED",
    });
  });

  it("throws AUTH_SESSION_MISSING when there is no session to update", async () => {
    const client = authClient({
      updateUser: async () => ({ error: { message: "Auth session missing!", name: "AuthSessionMissingError", status: 400 } }),
    });
    await expect(updatePasswordService(client, { password: NEW_FAKE_PASSWORD })).rejects.toMatchObject({
      code: "AUTH_SESSION_MISSING",
    });
  });

  it("throws AUTH_UNAVAILABLE when Supabase is down", async () => {
    const client = authClient({ updateUser: async () => ({ error: { message: "Bad gateway", status: 502 } }) });
    await expect(updatePasswordService(client, { password: NEW_FAKE_PASSWORD })).rejects.toMatchObject({
      code: "AUTH_UNAVAILABLE",
    });
  });
});

describe("confirmAuthLinkService", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function linkClient(result: { error: unknown } = { error: null }) {
    return authClient({ exchangeCodeForSession: async () => result, verifyOtp: async () => result });
  }

  it("exchanges a PKCE code for a session", async () => {
    const client = linkClient();
    await expect(confirmAuthLinkService(client, { code: "pkce-code" })).resolves.toEqual({});
    expect(client.auth.exchangeCodeForSession).toHaveBeenCalledWith("pkce-code");
    expect(client.auth.verifyOtp).not.toHaveBeenCalled();
  });

  it("verifies a token hash of a known email type", async () => {
    const client = linkClient();
    await expect(confirmAuthLinkService(client, { tokenHash: "hash", type: "recovery" })).resolves.toEqual({});
    expect(client.auth.verifyOtp).toHaveBeenCalledWith({ token_hash: "hash", type: "recovery" });
  });

  it.each([
    ["no params", {}],
    ["a token hash without type", { tokenHash: "hash" }],
    ["an unknown type", { tokenHash: "hash", type: "sms" }],
    ["an empty code", { code: "" }],
  ])("throws AUTH_LINK_INVALID for %s without calling Supabase", async (_label, params) => {
    const client = linkClient();
    await expect(confirmAuthLinkService(client, params)).rejects.toMatchObject({ code: "AUTH_LINK_INVALID" });
    expect(client.auth.exchangeCodeForSession).not.toHaveBeenCalled();
    expect(client.auth.verifyOtp).not.toHaveBeenCalled();
  });

  it.each([
    ["an expired code", { message: "flow state expired", code: "flow_state_expired", status: 403 }],
    ["a missing code verifier", { message: "code verifier", code: "bad_code_verifier", status: 400 }],
    ["an expired OTP", { message: "Token has expired", code: "otp_expired", status: 403 }],
  ])("throws AUTH_LINK_INVALID when Supabase rejects %s", async (_label, error) => {
    await expect(confirmAuthLinkService(linkClient({ error }), { code: "c" })).rejects.toMatchObject({
      code: "AUTH_LINK_INVALID",
    });
    await expect(
      confirmAuthLinkService(linkClient({ error }), { tokenHash: "h", type: "recovery" }),
    ).rejects.toMatchObject({ code: "AUTH_LINK_INVALID" });
  });

  it("throws AUTH_UNAVAILABLE when Supabase is down", async () => {
    const error = { message: "Bad gateway", status: 502 };
    await expect(confirmAuthLinkService(linkClient({ error }), { code: "c" })).rejects.toMatchObject({
      code: "AUTH_UNAVAILABLE",
    });
  });
});

describe("signInWithGoogleService", () => {
  const REDIRECT_TO = "http://127.0.0.1:3000/auth/callback?next=%2Finicio";
  const GOOGLE_URL = "https://example.supabase.co/auth/v1/authorize?provider=google";

  function oauthClient(result: unknown) {
    return authClient({ signInWithOAuth: async () => result });
  }

  it("returns the provider URL when Supabase starts the flow", async () => {
    const client = oauthClient({ data: { provider: "google", url: GOOGLE_URL }, error: null });

    const result = await signInWithGoogleService(client, REDIRECT_TO);

    expect(result).toEqual({ url: GOOGLE_URL });
  });

  it("asks Supabase for the Google provider with the callback URL", async () => {
    const client = oauthClient({ data: { provider: "google", url: GOOGLE_URL }, error: null });

    await signInWithGoogleService(client, REDIRECT_TO);

    expect(client.auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: { redirectTo: REDIRECT_TO },
    });
  });

  it("throws AUTH_OAUTH_FAILED when Supabase rejects the request", async () => {
    const error = { message: "Unsupported provider", code: "validation_failed", status: 400 };
    const client = oauthClient({ data: { provider: "google", url: null }, error });

    await expect(signInWithGoogleService(client, REDIRECT_TO)).rejects.toMatchObject({ code: "AUTH_OAUTH_FAILED" });
  });

  it("throws AUTH_OAUTH_FAILED when Supabase returns no URL", async () => {
    const client = oauthClient({ data: { provider: "google", url: null }, error: null });

    await expect(signInWithGoogleService(client, REDIRECT_TO)).rejects.toMatchObject({ code: "AUTH_OAUTH_FAILED" });
  });

  it("throws AUTH_UNAVAILABLE when Supabase is down", async () => {
    const error = { message: "Bad gateway", status: 502 };
    const client = oauthClient({ data: { provider: "google", url: null }, error });

    await expect(signInWithGoogleService(client, REDIRECT_TO)).rejects.toMatchObject({ code: "AUTH_UNAVAILABLE" });
  });
});

describe("exchangeOAuthCodeService", () => {
  function exchangeClient(result: { error: unknown } = { error: null }) {
    return authClient({ exchangeCodeForSession: async () => result });
  }

  it("exchanges the provider code for a session", async () => {
    const client = exchangeClient();

    await expect(exchangeOAuthCodeService(client, "pkce-code")).resolves.toEqual({});

    expect(client.auth.exchangeCodeForSession).toHaveBeenCalledWith("pkce-code");
  });

  it.each([
    ["a missing code", null],
    ["an empty code", ""],
  ])("throws AUTH_OAUTH_FAILED for %s without calling Supabase", async (_label, code) => {
    const client = exchangeClient();

    await expect(exchangeOAuthCodeService(client, code)).rejects.toMatchObject({ code: "AUTH_OAUTH_FAILED" });

    expect(client.auth.exchangeCodeForSession).not.toHaveBeenCalled();
  });

  it("throws AUTH_OAUTH_FAILED when Supabase rejects the code", async () => {
    const error = { message: "code verifier", code: "bad_code_verifier", status: 400 };

    await expect(exchangeOAuthCodeService(exchangeClient({ error }), "c")).rejects.toMatchObject({
      code: "AUTH_OAUTH_FAILED",
    });
  });

  it("throws AUTH_UNAVAILABLE when Supabase is down", async () => {
    const error = { message: "Bad gateway", status: 502 };

    await expect(exchangeOAuthCodeService(exchangeClient({ error }), "c")).rejects.toMatchObject({
      code: "AUTH_UNAVAILABLE",
    });
  });
});
