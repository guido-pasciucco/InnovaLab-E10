"use client";

import { Button } from "@/components/ui/button";

import { useActionState, useEffect, useRef, type FormEvent } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import { savePeriodCostLine } from "@/app/(business)/period-costs/actions";
import { dispatchInTransition } from "@/components/forms/dispatch-in-transition";
import { useServerFieldErrors } from "@/components/forms/use-server-field-errors";
import { TextField } from "@/components/ui/text-field";
import {
  formatMoneyInput,
  parseMoneyInput,
} from "@/lib/schemas/supplies/input-format";
import {
  periodCostLineSchema,
  type PeriodCostLineFormValues,
} from "@/lib/schemas/costs/period-costs";
import type { PeriodCostLineView } from "./period-costs-values";

const SERVER_FIELDS = ["concept", "amountPeriod"] as const;

type PeriodCostsFormProps = {
  // The month the screen is showing. It travels with the payload so a line
  // created from this screen belongs to that month.
  period: string;
  line: PeriodCostLineView | null;
  onCancel: () => void;
  onSaved: (line: PeriodCostLineView) => void;
};

// The single create/edit form of the catalog modal (#285, redesigned in #389).
// Same contract as the Insumos and Productos forms; the only fields are the
// concept and the amount of the month.
export function PeriodCostsForm({
  period,
  line,
  onCancel,
  onSaved,
}: PeriodCostsFormProps) {
  const isEditing = line !== null;
  const [state, submitAction, isPending] = useActionState(
    savePeriodCostLine,
    undefined,
  );

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    formState: { errors },
  } = useForm<PeriodCostLineFormValues>({
    resolver: zodResolver(periodCostLineSchema),
    defaultValues: {
      concept: line?.concept ?? "",
      // The input shows the AR format; the schema converts it to the canonical
      // decimal string on submit.
      amountPeriod: formatMoneyInput(line?.amountPeriod ?? ""),
    },
  });

  const hasServerFieldErrors = useServerFieldErrors(state, setError, SERVER_FIELDS);

  // Closing the modal on save must happen once, even if the parent re-renders
  // while the action result is still the current state.
  const notified = useRef(false);
  useEffect(() => {
    if (!state?.ok || notified.current) return;
    notified.current = true;
    onSaved(state.data);
  }, [state, onSaved]);

  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    void handleSubmit((data) => {
      dispatchInTransition(submitAction)({
        ...(isEditing ? { id: line.id } : {}),
        period,
        concept: data.concept,
        amountPeriod: data.amountPeriod,
      });
    })(event);
  };

  const conceptField = register("concept");
  const amountField = register("amountPeriod");

  return (
    <form onSubmit={handleFormSubmit} noValidate className="flex flex-col gap-4">
      {state && !state.ok && !hasServerFieldErrors && (
        <p
          role="alert"
          className="rounded-[16px] bg-danger-subtle px-4 py-3 text-sm font-medium text-danger"
        >
          {state.message}
        </p>
      )}

      <TextField
        label="Concepto"
        placeholder="Alquiler, luz, internet…"
        autoComplete="off"
        disabled={isPending}
        error={errors.concept?.message}
        {...conceptField}
      />

      <TextField
        label="Importe del mes"
        placeholder="20.000,00"
        inputMode="decimal"
        autoComplete="off"
        disabled={isPending}
        error={errors.amountPeriod?.message}
        className="tabular-nums"
        {...amountField}
        onBlur={(event) => {
          amountField.onBlur(event);
          // Show the amount in Argentine format once the user leaves the field,
          // as the supply catalog's money input does. An unreadable value is
          // kept as typed so the schema can explain what is wrong with it.
          const canonical = parseMoneyInput(event.currentTarget.value);
          if (canonical === "") return;

          const formatted = formatMoneyInput(canonical);
          if (formatted !== event.currentTarget.value) {
            event.currentTarget.value = formatted;
            setValue("amountPeriod", formatted, { shouldValidate: true });
          }
        }}
      />

      <div className="flex flex-col-reverse gap-3 sm:flex-row">
        <Button
          variant="outline"
          size="md"
          type="button"
          onClick={onCancel}
          disabled={isPending}
          className="sm:flex-1"
        >
          Cancelar
        </Button>
        <Button
          variant="primary"
          size="md"
          type="submit"
          disabled={isPending}
          className="sm:flex-1"
        >
          {isPending ? "Guardando…" : "Guardar"}
        </Button>
      </div>
    </form>
  );
}
