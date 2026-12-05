import { describe, expect, it, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { AppError } from "@/lib/errors/app-error";

const exchangeOAuthCodeService = vi.fn();
const client = { tag: "rsc-client" };

vi.mock("@/lib/supabase/rsc", () => ({ createRscSupabaseClient: async () => client }));
vi.mock("@/lib/services/auth", () => ({
  exchangeOAuthCodeService: (...args: unknown[]) => exchangeOAuthCodeService(...args),
}));

const { GET } = await import("./route");

// redirect() works by throwing; its digest carries the target URL.
async function redirectTarget(url: string): Promise<string> {
  try {
    await GET(new NextRequest(url));
  } catch (err) {
    const digest = (err as { digest?: string }).digest ?? "";
    const [kind, , target] = digest.split(";");
    if (kind === "NEXT_REDIRECT") return target;
    throw err;
  }
  throw new Error("GET did not redirect");
}

describe("GET /auth/callback", () => {
  beforeEach(() => {
    exchangeOAuthCodeService.mockReset();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("passes the provider code to the service", async () => {
    exchangeOAuthCodeService.mockResolvedValue({});

    await redirectTarget("http://localhost:3000/auth/callback?code=abc");

    expect(exchangeOAuthCodeService).toHaveBeenCalledWith(client, "abc");
  });

  it("redirects to the safe next path after signing in", async () => {
    exchangeOAuthCodeService.mockResolvedValue({});

    const target = await redirectTarget("http://localhost:3000/auth/callback?code=abc&next=/dashboard");

    expect(target).toBe("/dashboard");
  });

  it("defaults to /inicio when next is missing", async () => {
    exchangeOAuthCodeService.mockResolvedValue({});

    const target = await redirectTarget("http://localhost:3000/auth/callback?code=abc");

    expect(target).toBe("/inicio");
  });

  it("never redirects off-site through next", async () => {
    exchangeOAuthCodeService.mockResolvedValue({});

    const target = await redirectTarget("http://localhost:3000/auth/callback?code=abc&next=//evil.example");

    expect(target).toBe("/inicio");
  });

  it("returns to /login with the error code and next when the sign in fails", async () => {
    exchangeOAuthCodeService.mockRejectedValue(new AppError("AUTH_OAUTH_FAILED"));

    const target = await redirectTarget("http://localhost:3000/auth/callback?error=access_denied&next=/dashboard");

    expect(target).toBe("/login?error=AUTH_OAUTH_FAILED&next=%2Fdashboard");
  });

  it("returns to /login with AUTH_UNAVAILABLE when an unknown error is thrown", async () => {
    exchangeOAuthCodeService.mockRejectedValue(new Error("Missing Supabase environment variables"));

    const target = await redirectTarget("http://localhost:3000/auth/callback?code=abc");

    expect(target).toBe("/login?error=AUTH_UNAVAILABLE&next=%2Finicio");
  });
});
