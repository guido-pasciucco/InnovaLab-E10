"use client";

import { Button } from "@/components/ui/button";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { logout } from "./logout-action";

type LogoutButtonProps = {
  iconOnly?: boolean;
};

export default function LogoutButton({
  iconOnly = false,
}: LogoutButtonProps) {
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
    let result: Awaited<ReturnType<typeof logout>>;
    try {
      result = await logout();
    } catch {
      setLoading(false);
      setErrorMessage("No se pudo cerrar la sesión. Revisá tu conexión e intentá nuevamente.");
      return;
    }

    if (!result.ok) {
      setLoading(false);
      setErrorMessage("No se pudo cerrar la sesión. Intentá nuevamente.");
      return;
    }

    router.push("/login");
    router.refresh();
  }

  if (iconOnly) {
    return (
      <div className="relative shrink-0">
        <Button variant="ghost" size="sm"
          type="button"
          onClick={handleLogout}
          disabled={loading}
          aria-label={loading ? "Cerrando sesión" : "Cerrar sesión"}
          aria-busy={loading}
          title={loading ? "Cerrando sesión" : "Cerrar sesión"}
          className="inline-flex size-11! min-h-11! min-w-11! p-0! items-center justify-center rounded-xl text-fg-muted transition-colors hover:bg-surface-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-50"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="size-5"
          >
            <path d="M10 17l5-5-5-5M15 12H3" />
            <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
          </svg>
        </Button>
        {errorMessage && (
          <p
            role="alert"
            className="absolute right-0 top-full z-40 mt-2 w-56 rounded-lg border border-border-default bg-surface p-3 text-sm text-danger shadow-lg"
          >
            {errorMessage}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1">
      <Button variant="primary" size="md"
        type="button"
        onClick={handleLogout}
        disabled={loading}
        className="rounded-md! bg-action-primary! px-4! py-2! text-sm! font-medium! text-on-action-primary! hover:bg-action-primary-hover! disabled:bg-action-disabled! disabled:text-fg-disabled!"
      >
        {loading ? "Cerrando sesión..." : "Cerrar sesión"}
      </Button>
      {errorMessage && (
        <p role="alert" className="text-sm text-danger">
          {errorMessage}
        </p>
      )}
    </div>
  );
}
