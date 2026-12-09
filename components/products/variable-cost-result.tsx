import type { ProductItem } from "@/lib/schemas/products/products";
import { formatARS } from "@/lib/money/format";

type VariableCostResultProps = {
  costs: ProductItem["variableCosts"];
  unavailableCode?: ProductItem["variableCostsUnavailableCode"];
  // The amount was derived live from the current draft, not read from the
  // saved product. Both the preview and the server use the same calc engine.
  preview?: boolean;
  // Amount kept as a reference while a preview is shown.
  savedCosts?: ProductItem["variableCosts"];
  // The draft changed but cannot be derived yet, so the saved amount is shown.
  stale?: boolean;
};

function money(value: string): string {
  return formatARS(value) || "Importe no disponible";
}

/**
 * Read-only presentation of the engine's variable cost (#288). Shared by the
 * product form and the recipe detail so the calculated result never competes
 * visually with the editable fields and has a single implementation.
 */
export function VariableCostResult({
  costs,
  unavailableCode = null,
  preview = false,
  savedCosts = null,
  stale = false,
}: VariableCostResultProps) {
  const hasCosts = costs !== null && costs !== undefined;
  const isPreview = preview && hasCosts;
  const isStale = !isPreview && stale && hasCosts;
  const highlighted = isPreview || isStale;

  return (
    <section
      aria-label="Costo variable calculado"
      className="overflow-hidden rounded-[16px] border border-border-default bg-action-tonal"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-default bg-surface-tint px-4 py-2">
        <p className="text-xs font-bold tracking-[0.12em] text-fg-muted uppercase">
          {isPreview ? "Vista previa" : isStale ? "Último resultado guardado" : "Resultado calculado"}
        </p>
        <span
          className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
            highlighted
              ? "border-warning/40 bg-warning-subtle text-warning"
              : "border-border-default bg-surface text-fg-muted"
          }`}
        >
          {isPreview ? "Sin guardar" : isStale ? "Cambios sin guardar" : "Solo lectura"}
        </span>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-3 px-4 py-3">
        <div className="min-w-0 space-y-0.5">
          <p className="text-sm font-semibold text-fg">Costo variable por unidad</p>
          <p role={highlighted ? "status" : undefined} className="text-xs text-fg-muted">
            {isStale
              ? "Completá la receta para ver la vista previa."
              : hasCosts
                ? `Costo de ingredientes: ${money(costs.ingredientsCost)}`
                : "Completá la receta y el rendimiento para ver el cálculo."}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-2xl font-bold tabular-nums text-fg">
            {hasCosts ? money(costs.unitCost) : "—"}
          </p>
          {isPreview && savedCosts?.unitCost && (
            <p className="mt-0.5 text-xs text-fg-muted">
              Guardado: {money(savedCosts.unitCost)}
            </p>
          )}
        </div>
      </div>

      {!hasCosts && unavailableCode !== null && (
        <p className="border-t border-border-default px-4 py-2 text-sm text-fg-muted">
          No se puede calcular el costo variable con los datos actuales de la receta.
        </p>
      )}
    </section>
  );
}
