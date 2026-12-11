"use client";

import { Button } from "@/components/ui/button";

import Link from "next/link";
import {
  useActionState,
  useEffect,
  useId,
  useRef,
  type FormEvent,
  type ReactNode,
} from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import { saveProduct } from "@/app/(business)/products/actions";
import {
  productFormSchema,
  type ProductFormValues,
  type ProductItem,
} from "@/lib/schemas/products/products";
import { dispatchInTransition } from "@/components/forms/dispatch-in-transition";
import { useServerFieldErrors } from "@/components/forms/use-server-field-errors";
import { FormGrid } from "@/components/ui/form-grid";
import { PrimaryButton } from "@/components/ui/primary-button";
import { TextField } from "@/components/ui/text-field";
import { toProductFormDefaults } from "./product-form-defaults";
import { RecipeYieldField } from "./recipe-yield-field";

type ProductFormProps = {
  product: ProductItem | null;
  onCancel: () => void;
  onSaved: (product: ProductItem) => void;
};

const SERVER_FIELDS: readonly (keyof ProductFormValues)[] = [
  "name",
  "yieldQuantity",
];

function FormSection({
  id,
  eyebrow,
  title,
  description,
  children,
}: {
  id: string;
  eyebrow: string;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="space-y-3">
      <header className="space-y-0.5">
        <p className="text-xs font-bold tracking-[0.12em] text-brand-green-700 uppercase">
          {eyebrow}
        </p>
        <h3 id={id} className="text-base font-semibold text-fg">
          {title}
        </h3>
        {description && <p className="text-sm text-fg-muted">{description}</p>}
      </header>
      {children}
    </section>
  );
}

export function ProductForm({
  product,
  onCancel,
  onSaved,
}: ProductFormProps) {
  const [state, submitAction, isPending] = useActionState(saveProduct, undefined);
  const sectionId = useId();

  const {
    register,
    control,
    handleSubmit,
    setError,
    setValue,
    formState: { errors },
  } = useForm<ProductFormValues>({
    resolver: zodResolver(productFormSchema),
    defaultValues: toProductFormDefaults(product),
  });

  const productName = useWatch({ control, name: "name" });
  const yieldQuantity = useWatch({ control, name: "yieldQuantity" });

  const hasServerFieldErrors = useServerFieldErrors(state, setError, SERVER_FIELDS);
  const isSubmittingRef = useRef(false);

  useEffect(() => {
    if (!isPending && isSubmittingRef.current) isSubmittingRef.current = false;
  }, [isPending]);

  useEffect(() => {
    if (state?.ok) onSaved(state.data);
  }, [state, onSaved]);

  const handleSubmitAction = (values: ProductFormValues) => {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;

    dispatchInTransition(submitAction)({
      ...values,
      ...(product ? { id: product.id } : {}),
    });
  };

  return (
    <form
      onSubmit={(event: FormEvent<HTMLFormElement>) => void handleSubmit(handleSubmitAction)(event)}
      noValidate
      aria-busy={isPending}
      className="flex flex-col gap-5"
    >
      {state && !state.ok && !hasServerFieldErrors && (
        <p role="alert" className="rounded-[14px] border border-danger/30 bg-danger-subtle px-4 py-3 text-sm font-medium text-danger">
          {state.message}
        </p>
      )}

      <FormSection
        id={`${sectionId}-data`}
        eyebrow="Datos del producto"
        title="¿Qué estás calculando?"
        description="Ponéle nombre y cargá el rendimiento. La capacidad mensual se carga después, en cada presentación."
      >
        <FormGrid stackOnMobile className="sm:[&_label]:min-h-12">
          <TextField
            label="Nombre del producto"
            placeholder="Pan flauta"
            disabled={isPending}
            error={errors.name?.message}
            {...register("name")}
          />
          <p className="text-sm text-fg">
            {product ? (
              <>
                La capacidad se carga en cada presentación.{" "}
                <Link
                  href={`/products/${product.id}/presentations`}
                  className="font-semibold text-link underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  Ver presentaciones
                </Link>
              </>
            ) : (
              "Al guardarlo, vas a poder cargar la capacidad en Presentaciones."
            )}
          </p>
        </FormGrid>
      </FormSection>

      <FormSection
        id={`${sectionId}-yield`}
        eyebrow="Rendimiento"
        title="¿Cuántas unidades rinde?"
        description="Se usa para calcular el costo cuando cargues los ingredientes."
      >
        <RecipeYieldField
          productName={productName}
          value={yieldQuantity}
          onChange={(value) =>
            setValue("yieldQuantity", value, { shouldValidate: true })
          }
          error={errors.yieldQuantity?.message}
        />
      </FormSection>

      <div className="flex gap-3 border-t border-border-default pt-4">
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
