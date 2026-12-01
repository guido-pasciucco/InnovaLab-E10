"use client";

import { generateVersion } from "@/app/(business)/versiones/actions";
import { useFormDataAction } from "@/components/forms/use-form-data-action";
import { Button } from "@/components/ui/button";
import { FormBanner } from "@/components/ui/page-shell";

export function GenerateVersionButton() {
  const { state, pending, onSubmit, formError } = useFormDataAction(generateVersion);

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2">
      <Button type="submit" disabled={pending}>
        {pending ? "Guardando…" : "Generar versión"}
      </Button>
      <FormBanner message={formError} />
      {state?.ok && <FormBanner message="Versión guardada." tone="success" />}
    </form>
  );
}
