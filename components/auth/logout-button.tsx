"use client";

import { Button } from "@/components/ui/button";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { logout } from "./logout-action";

export default function LogoutButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function handleLogout() {
    setLoading(true);
    setErrorMessage("");

    // The action returns the result (never throws to the client), so
    // sign-out failures can be shown inline instead of navigating blindly.
    // The call itself can still reject (offline, deploy in progress):
    // that must re-enable the button instead of leaving it stuck.
    const SIGN_OUT_ERROR = "No se pudo cerrar la sesión. Revisá tu conexión e intentá de nuevo.";
    let result: Awaited<ReturnType<typeof logout>>;
    try {
      result = await logout();
    } catch {
      setLoading(false);
      setErrorMessage(SIGN_OUT_ERROR);
      return;
    }

    if (!result.ok) {
      setLoading(false);
      setErrorMessage(SIGN_OUT_ERROR);
      return;
    }

    router.push("/login");
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-1">
      <Button variant="primary" size="md"
        type="button"
        onClick={handleLogout}
        disabled={loading}
        className="rounded-md! bg-action-primary! px-4! py-2! text-sm! font-medium! text-on-action-primary! hover:bg-action-primary-hover! disabled:bg-action-disabled! disabled:text-fg-disabled!"
      >
        {loading ? "Cerrando sesión…" : "Cerrar sesión"}
      </Button>
      {errorMessage && (
        <p role="alert" className="text-sm text-danger">
          {errorMessage}
        </p>
      )}
    </div>
  );
}
