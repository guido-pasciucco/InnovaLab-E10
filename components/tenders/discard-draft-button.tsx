"use client";

import { startTransition, useActionState } from "react";

import { discardTenderDraft } from "@/app/(business)/licitaciones/actions";
import { Button } from "@/components/ui/button";

// From a draft row in /licitaciones: discards only that draft, without
// opening it first. Reuses the same action as the button inside the form.
export function DiscardDraftButton({ draftId, number }: { draftId: string; number: number }) {
  const [state, discard, discarding] = useActionState(discardTenderDraft, undefined);

  return (
    <div className="flex flex-col gap-1">
      <Button
        variant="ghost"
        size="sm"
        type="button"
        disabled={discarding}
        onClick={() => {
          const data = new FormData();
          data.set("draftId", draftId);
          startTransition(() => discard(data));
        }}
      >
        {discarding ? "Descartando…" : `Descartar borrador N° ${number}`}
      </Button>
      {state && !state.ok ? (
        <p role="alert" className="text-sm text-danger">
          {state.message}
        </p>
      ) : null}
    </div>
  );
}
