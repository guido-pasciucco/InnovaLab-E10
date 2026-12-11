"use client";

import { Button } from "@/components/ui/button";

import { useActionState, useEffect, useMemo, useRef } from "react";
import { useForm, useWatch, type Path } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import { saveIngredient } from "@/app/(business)/products/[id]/ingredients/actions";
import {
  createIngredientFormSchema,
  toCatalogSupplies,
  type IngredientFormValues,
  type ProductRecipeItem,
  type RecipeSupplyOption,
} from "@/lib/schemas/products/products";
import { getSupplyUnitsForFamily } from "@/lib/schemas/supplies/units";
import { deriveProductCosts } from "@/lib/calc/deriveProductCosts";
import { formatARS } from "@/lib/money/format";
import { dispatchInTransition } from "@/components/forms/dispatch-in-transition";
import { useServerFieldErrors } from "@/components/forms/use-server-field-errors";
import { PrimaryButton } from "@/components/ui/primary-button";
import { SelectField } from "@/components/ui/select-field";
import { TextField } from "@/components/ui/text-field";

type IngredientFormProps = {
  productId: string;
  yieldQuantity: string | null;
  line: ProductRecipeItem | null;
  supplies: RecipeSupplyOption[];
  onCancel: () => void;
  onSaved: () => void;
};

const SERVER_FIELDS: readonly Path<IngredientFormValues>[] = ["supplyId", "quantity", "unit"];

export function IngredientForm({
  productId,
  yieldQuantity,
  line,
  supplies,
  onCancel,
  onSaved,
}: IngredientFormProps) {
  const [state, submitAction, isPending] = useActionState(saveIngredient, undefined);
  const schema = useMemo(() => createIngredientFormSchema(supplies), [supplies]);
  const catalog = useMemo(() => toCatalogSupplies(supplies), [supplies]);

  const {
    register,
    control,
    handleSubmit,
    setError,
    setValue,
    formState: { errors },
  } = useForm<IngredientFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      supplyId: line?.supplyId ?? "",
      quantity: line?.quantity ?? "",
      unit: line?.unit ?? "",
    },
  });

  const supplyId = useWatch({ control, name: "supplyId" });
  const quantity = useWatch({ control, name: "quantity" });
  const unit = useWatch({ control, name: "unit" });
  const selected = supplies.find((supply) => supply.id === supplyId);
  const unitOptions = selected?.family ? getSupplyUnitsForFamily(selected.family) : [];

  const preview = useMemo(() => {
    const draft = schema.safeParse({ supplyId, quantity, unit });
    if (!draft.success || yieldQuantity === null) return null;
    return deriveProductCosts(
      { yieldQuantity, recipe: [draft.data] },
      catalog.filter((supply) => supply.id === draft.data.supplyId),
    );
  }, [catalog, quantity, schema, supplyId, unit, yieldQuantity]);

  const supplyField = register("supplyId");
  const hasServerFieldErrors = useServerFieldErrors(state, setError, SERVER_FIELDS);
  const isSubmittingRef = useRef(false);

  useEffect(() => {
    if (!isPending && isSubmittingRef.current) isSubmittingRef.current = false;
  }, [isPending]);

  useEffect(() => {
    if (state?.ok) onSaved();
  }, [state, onSaved]);

  const handleSubmitAction = (values: IngredientFormValues) => {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;

    dispatchInTransition(submitAction)({
      ...values,
      productId,
      ...(line ? { originalSupplyId: line.supplyId } : {}),
    });
  };

  return (
    <form
      onSubmit={(event) => void handleSubmit(handleSubmitAction)(event)}
      noValidate
      className="flex flex-col gap-4"
    >
      {state && !state.ok && !hasServerFieldErrors && (
        <p role="alert" className="text-sm text-danger">
          {state.message}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-[1fr_110px_150px]">
        <SelectField
          label="Insumo"
          disabled={isPending || Boolean(line)}
          error={errors.supplyId?.message}
          {...supplyField}
          onChange={(event) => {
            supplyField.onChange(event);
            setValue("unit", supplies.find((supply) => supply.id === event.target.value)?.defaultUnit ?? "", {
              shouldValidate: false,
            });
          }}
        >
          <option value="">Elegí un insumo</option>
          {supplies.map((supply) => (
            <option key={supply.id} value={supply.id}>
              {supply.name}
            </option>
          ))}
        </SelectField>

        <TextField
          label="Cantidad"
          placeholder="250"
          inputMode="decimal"
          disabled={isPending}
          error={errors.quantity?.message}
          {...register("quantity")}
        />

        <SelectField
          label="Unidad"
          disabled={!selected || isPending}
          error={errors.unit?.message}
          {...register("unit")}
        >
          <option value="">{selected ? "Elegí la unidad" : "Elegí un insumo"}</option>
          {unitOptions.map((unit) => (
            <option key={unit.value} value={unit.value}>
              {unit.label}
            </option>
          ))}
        </SelectField>
      </div>

      <p role="status" className="text-sm text-fg-muted">
        {preview?.costs
          ? `Costo variable por unidad con esta línea: ${formatARS(preview.costs.unitCost)}`
          : "Completá el insumo, la cantidad y la unidad para ver el costo."}
      </p>

      <div className="flex gap-3">
        <PrimaryButton type="submit" disabled={isPending}>
          {isPending ? "Guardando…" : "Guardar"}
        </PrimaryButton>
        <Button variant="ghost" size="md" type="button" onClick={onCancel} disabled={isPending}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
