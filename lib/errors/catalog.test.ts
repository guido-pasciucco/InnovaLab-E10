import { describe, expect, it } from "vitest";
import { ERROR_CATALOG } from "./catalog";

// Generic codes are shared by every domain, so their messages must not
// mention any specific feature. Everything else needs a DOMAIN_ prefix.
const GENERIC_CODES = ["VALIDATION", "UNAUTHORIZED", "INTERNAL"];

describe("ERROR_CATALOG", () => {
  it("keeps generic codes with generic messages", () => {
    expect(ERROR_CATALOG.VALIDATION.message).toBe("Invalid input");
    expect(ERROR_CATALOG.INTERNAL.message).toBe("Something went wrong");
  });

  it("prefixes every domain-specific code with its domain", () => {
    const domainCodes = Object.keys(ERROR_CATALOG).filter((c) => !GENERIC_CODES.includes(c));
    for (const code of domainCodes) {
      expect(code).toMatch(/^[A-Z]+_[A-Z_]+$/);
    }
  });

  it("exposes CALC_DRAFT_MISSING as a silent 404", () => {
    expect(ERROR_CATALOG.CALC_DRAFT_MISSING).toMatchObject({
      status: 404,
      logLevel: "silent",
    });
  });

  it("exposes CALC_COST_LINE_NOT_FOUND as a silent 404", () => {
    expect(ERROR_CATALOG.CALC_COST_LINE_NOT_FOUND).toMatchObject({
      status: 404,
      logLevel: "silent",
    });
  });

  it("exposes COST_CATALOG_LINE_NOT_FOUND as a silent 404", () => {
    expect(ERROR_CATALOG.COST_CATALOG_LINE_NOT_FOUND).toMatchObject({
      status: 404,
      logLevel: "silent",
    });
  });

  it("exposes the step 7 scenario codes", () => {
    expect(ERROR_CATALOG.CALC_SCENARIO_NOT_FOUND).toMatchObject({ status: 404, logLevel: "silent" });
    expect(ERROR_CATALOG.CALC_SCENARIO_LIMIT_REACHED).toMatchObject({ status: 409 });
    expect(ERROR_CATALOG.CALC_SCENARIO_BASE_LOCKED).toMatchObject({ status: 409 });
    expect(ERROR_CATALOG.CALC_SCENARIO_INVALID_PRICE).toMatchObject({ status: 422 });
  });

  it("exposes the auth-specific codes", () => {
    expect(ERROR_CATALOG.AUTH_INVALID_CREDENTIALS).toMatchObject({ status: 401 });
    expect(ERROR_CATALOG.AUTH_UNAVAILABLE).toMatchObject({ status: 503 });
    expect(ERROR_CATALOG.AUTH_RATE_LIMITED).toMatchObject({ status: 429 });
    expect(ERROR_CATALOG.AUTH_EMAIL_RATE_LIMITED).toMatchObject({ status: 429 });
    expect(ERROR_CATALOG.AUTH_EMAIL_NOT_CONFIRMED).toMatchObject({ status: 403 });
    expect(ERROR_CATALOG.AUTH_SESSION_MISSING).toMatchObject({ status: 401 });
    expect(ERROR_CATALOG.AUTH_SIGNUP_FAILED).toMatchObject({ status: 400 });
    expect(ERROR_CATALOG.AUTH_EMAIL_TAKEN).toMatchObject({ status: 409 });
    expect(ERROR_CATALOG.AUTH_SIGNOUT_FAILED).toMatchObject({ status: 500 });
    expect(ERROR_CATALOG.AUTH_PASSWORD_UPDATE_FAILED).toMatchObject({ status: 422 });
    expect(ERROR_CATALOG.AUTH_OAUTH_FAILED).toMatchObject({ status: 400 });
    expect(ERROR_CATALOG.KNOWLEDGE_UNAVAILABLE).toMatchObject({ status: 503, logLevel: "error" });
    expect(ERROR_CATALOG.ANALYST_QUERY_REJECTED).toMatchObject({ status: 422, logLevel: "silent" });
    expect(ERROR_CATALOG.ANALYST_QUERY_FAILED).toMatchObject({ status: 422, logLevel: "silent" });
    expect(ERROR_CATALOG.ANALYST_QUERY_TIMEOUT).toMatchObject({ status: 504, logLevel: "warn" });
    expect(ERROR_CATALOG.CHAT_DATOS_DISABLED).toMatchObject({ status: 404, logLevel: "silent" });
    expect(ERROR_CATALOG.CHAT_DATOS_UNAVAILABLE).toMatchObject({ status: 503, logLevel: "error" });
  });

  it("exposes the product and supply-in-use codes", () => {
    expect(ERROR_CATALOG.PRODUCT_NOT_FOUND).toMatchObject({
      status: 404,
      logLevel: "silent",
    });
    expect(ERROR_CATALOG.PRODUCT_RECIPE_NEEDS_INGREDIENT).toMatchObject({
      status: 422,
      logLevel: "silent",
    });
    expect(ERROR_CATALOG.SUPPLY_IN_USE).toMatchObject({
      status: 409,
      logLevel: "silent",
      message: expect.stringContaining("todas las recetas y presentaciones"),
    });
    expect(ERROR_CATALOG.SUPPLY_NOT_INGREDIENT).toMatchObject({
      status: 422,
      logLevel: "silent",
    });
  });

  it("exposes the presentation codes", () => {
    expect(ERROR_CATALOG.SUPPLY_NOT_PACKAGING).toMatchObject({
      status: 422,
      logLevel: "silent",
    });
    expect(ERROR_CATALOG.PRESENTATION_NOT_FOUND).toMatchObject({
      status: 404,
      logLevel: "silent",
    });
  });
});
