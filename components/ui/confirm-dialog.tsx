"use client";

import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { CatalogModal } from "@/components/ui/catalog-modal";

type ConfirmDialogProps = {
  title: string;
  description: ReactNode;
  // Text of the action that confirms. It names the action ("Borrar"), not the
  // object, so the same dialog works for delete, discard and any future flow.
  confirmLabel: string;
  // Shown while the action runs; the confirm button is disabled meanwhile.
  pendingLabel?: string;
  pending?: boolean;
  tone?: "danger" | "primary";
  onConfirm: () => void;
  onCancel: () => void;
};

// Confirmation before a destructive action (UI-08), reusing the accessible
// modal of the catalogs. Focus lands on Cancel, so Enter never deletes by
// accident, and the dialog closes with Escape or a backdrop click like any
// other modal. It is only the confirmation: the caller runs the action and
// decides when to close it.
export function ConfirmDialog({
  title,
  description,
  confirmLabel,
  pendingLabel,
  pending = false,
  tone = "danger",
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <CatalogModal title={title} onClose={onCancel}>
      <div className="space-y-5">
        <div className="text-sm text-fg-muted">{description}</div>

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button
            variant="outline"
            size="md"
            type="button"
            onClick={onCancel}
            disabled={pending}
          >
            Cancelar
          </Button>
          <Button
            variant={tone === "danger" ? "danger" : "primary"}
            size="md"
            type="button"
            onClick={onConfirm}
            disabled={pending}
          >
            {pending ? (pendingLabel ?? "Procesando…") : confirmLabel}
          </Button>
        </div>
      </div>
    </CatalogModal>
  );
}
