import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "@/lib/errors/app-error";

const getSessionUserService = vi.fn();
const readPendingSupplierSignupService = vi.fn();
const completeSupplierSignupService = vi.fn();
const clearPendingSupplierSignupService = vi.fn();
const client = { tag: "rsc-client" };
const user = { id: "user-1", email: "molino@example.com" };
const pending = { businessName: "Molino", cuit: "20123456786" };

vi.mock("@/lib/supabase/rsc", () => ({ createRscSupabaseClient: async () => client }));
vi.mock("@/lib/services/auth", () => ({
  getSessionUserService: (...args: unknown[]) => getSessionUserService(...args),
}));
vi.mock("@/lib/services/suppliers", () => ({
  readPendingSupplierSignupService: (...args: unknown[]) => readPendingSupplierSignupService(...args),
  completeSupplierSignupService: (...args: unknown[]) => completeSupplierSignupService(...args),
  clearPendingSupplierSignupService: (...args: unknown[]) => clearPendingSupplierSignupService(...args),
}));

const { GET } = await import("./route");

// redirect() works by throwing; its digest carries the target URL.
async function redirectTarget(): Promise<string> {
  try {
    await GET();
  } catch (err) {
    const digest = (err as { digest?: string }).digest ?? "";
    const [kind, , target] = digest.split(";");
    if (kind === "NEXT_REDIRECT") return target;
    throw err;
  }
  throw new Error("GET did not redirect");
}

describe("GET /proveedores/registro/completar", () => {
  beforeEach(() => {
    getSessionUserService.mockReset().mockResolvedValue(user);
    readPendingSupplierSignupService.mockReset().mockResolvedValue(pending);
    completeSupplierSignupService.mockReset().mockResolvedValue(undefined);
    clearPendingSupplierSignupService.mockReset().mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("sends a visitor without a session to log in first", async () => {
    getSessionUserService.mockRejectedValue(new AppError("UNAUTHORIZED"));

    await expect(redirectTarget()).resolves.toBe("/login?next=%2Fproveedores%2Fregistro");
    expect(completeSupplierSignupService).not.toHaveBeenCalled();
  });

  it("goes back to the form when there is no pending supplier data", async () => {
    readPendingSupplierSignupService.mockResolvedValue(null);

    await expect(redirectTarget()).resolves.toBe("/proveedores/registro");
    expect(completeSupplierSignupService).not.toHaveBeenCalled();
  });

  it("writes the supplier row, clears the pending data and opens the panel", async () => {
    await expect(redirectTarget()).resolves.toBe("/proveedor");
    expect(completeSupplierSignupService).toHaveBeenCalledWith(user.id, user.email, pending);
    expect(clearPendingSupplierSignupService).toHaveBeenCalledWith(client);
  });

  it("opens the panel when the account is already a supplier", async () => {
    completeSupplierSignupService.mockRejectedValue(new AppError("SUPPLIER_ALREADY_REGISTERED"));

    await expect(redirectTarget()).resolves.toBe("/proveedor");
  });

  it("returns to the form with the code of any other failure", async () => {
    completeSupplierSignupService.mockRejectedValue(new AppError("SUPPLIER_CUIT_TAKEN"));

    await expect(redirectTarget()).resolves.toBe("/proveedores/registro?error=SUPPLIER_CUIT_TAKEN");
    expect(clearPendingSupplierSignupService).not.toHaveBeenCalled();
  });
});
