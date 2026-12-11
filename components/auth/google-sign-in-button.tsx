"use client";

import { unstable_rethrow } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";

import { authErrorMessage } from "./auth-error-messages";
import { signInWithGoogle } from "./google-sign-in-action";

function GoogleIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.1A6.6 6.6 0 0 1 5.5 12c0-.73.13-1.44.34-2.1V7.06H2.18A11 11 0 0 0 1 12c0 1.78.43 3.45 1.18 4.94l3.66-2.84z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z"
      />
    </svg>
  );
}

const CONNECTION_ERROR = "No pudimos conectar con el servicio de acceso. Intentá de nuevo en unos minutos.";

// `next` arrives already sanitized by the page; the action sanitizes it again.
export default function GoogleSignInButton({ next }: { next?: string }) {
  const [pending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function handleClick() {
    setErrorMessage(null);
    startTransition(async () => {
      // On success the action redirects the browser to Google, so a result
      // only comes back when it failed. For an external redirect Next rejects
      // the call with its redirect error while it navigates away: rethrow it
      // so it is not shown as a failure. Any other rejection (offline, deploy
      // in progress) is a real failure and must re-enable the button.
      try {
        const result = await signInWithGoogle(next);
        if (result && !result.ok) setErrorMessage(authErrorMessage(result.code) ?? result.message);
      } catch (err) {
        unstable_rethrow(err);
        setErrorMessage(CONNECTION_ERROR);
      }
    });
  }

  return (
    <div className="flex flex-col gap-2">
      {errorMessage && (
        <p role="alert" className="text-center text-xs text-danger lg:text-sm">
          {errorMessage}
        </p>
      )}
      <Button
        variant="outline"
        size="md"
        type="button"
        onClick={handleClick}
        disabled={pending}
        className="h-10 w-full rounded-md lg:h-[44px] lg:text-base"
      >
        <GoogleIcon />
        {pending ? "Redirigiendo a Google…" : "Continuar con Google"}
      </Button>
    </div>
  );
}

// Separator between the email form and the social sign in.
export function AuthMethodDivider() {
  return (
    <div className="my-4 flex items-center gap-3 text-xs text-fg-muted lg:text-sm" aria-hidden="true">
      <span className="h-px flex-1 bg-border-default" />o<span className="h-px flex-1 bg-border-default" />
    </div>
  );
}
