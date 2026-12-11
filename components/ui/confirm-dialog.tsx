"use client";

import { Button } from "@/components/ui/button";
import { CatalogModal } from "@/components/ui/catalog-modal";

type ConfirmDialogProps = {
  title: string;
  description?: string;
  confirmLabel?: string;
  pendingLabel?: string;
  cancelLabel?: string;
  pending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

// Shared confirmation step placed before a destructive Server Action. It reuses
// CatalogModal, so it inherits the focus trap, Escape/backdrop dismissal and
// focus restore. Cancel and confirm are explicit buttons; no action runs until
// the user confirms.
export function ConfirmDialog({
  title,
  description,
  confirmLabel = "Confirmar",
  pendingLabel,
  cancelLabel = "Cancelar",
  pending = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <CatalogModal
      title={title}
      description={description}
      onClose={pending ? () => {} : onCancel}
    >
      <div className="flex justify-end gap-2 border-t border-border-control pt-4">
        <Button
          variant="ghost"
          size="md"
          type="button"
          onClick={onCancel}
          disabled={pending}
          className="min-h-11! rounded-[14px]! border! border-border-control! px-4! py-2! text-sm! font-semibold! text-fg! hover:bg-surface-tint! focus-visible:outline-2! focus-visible:outline-offset-2! focus-visible:outline-focus! disabled:opacity-50!"
        >
          {cancelLabel}
        </Button>
        <Button
          variant="danger"
          size="md"
          type="button"
          onClick={onConfirm}
          disabled={pending}
          className="min-h-11! rounded-[14px]! bg-danger! px-4! py-2! text-sm! font-semibold! text-white! hover:bg-danger/90! focus-visible:outline-2! focus-visible:outline-offset-2! focus-visible:outline-focus! disabled:opacity-50!"
        >
          {pending ? (pendingLabel ?? confirmLabel) : confirmLabel}
        </Button>
      </div>
    </CatalogModal>
  );
}
