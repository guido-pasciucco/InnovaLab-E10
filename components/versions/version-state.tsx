import { calculateMinimumUnitPrice } from "@/lib/calc/supplyCost";
import { formatARS } from "@/lib/money/format";
import { sumMoney } from "@/lib/money/sum";
import { getSupplyUnitBasis } from "@/lib/schemas/supplies/units";
import { Card } from "@/components/ui/page-shell";
import {
  formatMonthlyCapacity,
  MONTHLY_CAPACITY_EMPTY_LABEL,
} from "@/components/products/monthly-capacity";
import { formatPeriodLabel } from "@/components/period-costs/period-costs-values";
import {
  moneyFormat,
  quantityFormat,
  unitPriceFormat,
} from "@/components/supplies/format";
import type {
  EntityRecord,
  ReconstructedBusinessState,
} from "@/lib/services/reconstruct-business-state";
import type { VersionProductResult } from "@/lib/services/version-results";

// Read-only snapshot of a saved version (#versiones detail). It renders the
// reconstructed state with the same tables and formats as the live catalog
// screens, so a version reads as "the business at that point", not as a raw
// change-log dump. Server component: no interactivity, no actions.

function text(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  return String(value);
}

function display(value: unknown): string {
  return text(value) ?? "—";
}

function quantity(value: unknown): string {
  const raw = text(value);
  if (raw === null) return "—";
  const numeric = Number(raw);
  return Number.isFinite(numeric) ? quantityFormat.format(numeric) : raw;
}

function money(value: unknown): string {
  const raw = text(value);
  if (raw === null) return "—";
  return moneyFormat.format(Number(raw));
}

function optionalNumber(value: unknown): number | null {
  const raw = text(value);
  if (raw === null) return null;
  const numeric = Number(raw);
  return Number.isFinite(numeric) ? numeric : null;
}

function capacityLabel(value: unknown): string {
  const capacity = formatMonthlyCapacity(optionalNumber(value));
  return capacity === MONTHLY_CAPACITY_EMPTY_LABEL ? capacity : `${capacity} unidades`;
}

function yieldLabel(value: unknown): string {
  const raw = text(value);
  if (raw === null) return "Sin rendimiento cargado";
  const numeric = Number(raw);
  const formatted = Number.isFinite(numeric) ? quantityFormat.format(numeric) : raw;
  return `${formatted} ${raw === "1" ? "unidad" : "unidades"}`;
}

function nameMap(records: EntityRecord[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const record of records) {
    const name = text(record.fields.name) ?? text(record.fields.concept);
    if (name !== null) map.set(record.id, name);
  }
  return map;
}

const thClass =
  "px-3 py-2.5 whitespace-nowrap text-xs font-semibold tracking-wide text-fg-muted uppercase";
const tdClass = "px-3 py-2.5 whitespace-nowrap tabular-nums text-fg";

function CatalogTable({ supplies }: { supplies: EntityRecord[] }) {
  if (supplies.length === 0) {
    return <p className="text-sm text-fg-muted">Sin ítems en este punto.</p>;
  }

  return (
    <div className="max-w-full overflow-x-auto rounded-2xl border border-border-default bg-surface shadow-sm">
      <table className="w-full min-w-160 text-left text-sm">
        <thead>
          <tr className="border-b border-border-control bg-surface-tint">
            <th scope="col" className={`${thClass} min-w-40`}>
              Nombre
            </th>
            <th scope="col" className={thClass}>
              Compra
            </th>
            <th scope="col" className={thClass}>
              Precio
            </th>
            <th scope="col" className={thClass}>
              Unidad mínima
            </th>
            <th scope="col" className={thClass}>
              Costo por unidad mínima
            </th>
          </tr>
        </thead>
        <tbody>
          {supplies.map((supply) => {
            const purchasePrice = text(supply.fields.purchasePrice);
            const purchaseQuantity = text(supply.fields.purchaseQuantity);
            const purchaseUnit = text(supply.fields.purchaseUnit);
            const unitPrice =
              purchasePrice !== null &&
              purchaseQuantity !== null &&
              purchaseUnit !== null
                ? calculateMinimumUnitPrice(
                    purchasePrice,
                    purchaseQuantity,
                    purchaseUnit,
                  )
                : null;

            return (
              <tr
                key={supply.id}
                className="border-b border-border-default transition-colors last:border-0 hover:bg-surface-tint/70"
              >
                <td className="min-w-40 px-3 py-2.5 font-medium text-fg">
                  {display(supply.fields.name)}
                </td>
                <td className={tdClass}>
                  {purchaseQuantity !== null && purchaseUnit !== null
                    ? `${quantityFormat.format(Number(purchaseQuantity))} ${purchaseUnit}`
                    : "—"}
                </td>
                <td className={tdClass}>{money(supply.fields.purchasePrice)}</td>
                <td className={tdClass}>
                  {purchaseUnit !== null
                    ? (getSupplyUnitBasis(purchaseUnit)?.minimumUnit ?? "—")
                    : "—"}
                </td>
                <td className={`${tdClass} font-medium`}>
                  {unitPrice !== null ? unitPriceFormat.format(Number(unitPrice)) : "—"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function RecipeTable({
  productId,
  state,
  supplyNames,
}: {
  productId: string;
  state: ReconstructedBusinessState;
  supplyNames: Map<string, string>;
}) {
  const lines = state.recipe.filter((line) => line.productId === productId);
  if (lines.length === 0) {
    return <p className="text-sm text-fg-muted">Sin ingredientes cargados.</p>;
  }

  return (
    <div className="overflow-x-auto rounded-2xl border border-border-default bg-surface shadow-sm">
      <table className="w-full text-left text-sm">
        <thead className="bg-surface-tint">
          <tr className="border-b border-border-default">
            <th scope="col" className="px-3 py-2.5 text-xs font-bold tracking-wide text-fg-muted uppercase">
              Insumo
            </th>
            <th
              scope="col"
              className="px-3 py-2.5 text-right text-xs font-bold tracking-wide text-fg-muted uppercase"
            >
              Cantidad
            </th>
            <th scope="col" className="px-3 py-2.5 text-xs font-bold tracking-wide text-fg-muted uppercase">
              Unidad
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border-default">
          {lines.map((line) => (
            <tr key={`${line.productId}:${line.supplyId}`} className="transition-colors hover:bg-surface-tint/70">
              <td className="px-3 py-3 text-fg">
                {supplyNames.get(line.supplyId) ?? "Insumo no disponible"}
              </td>
              <td className="px-3 py-3 text-right font-semibold tabular-nums text-fg">
                {quantity(line.quantity)}
              </td>
              <td className="px-3 py-3 text-fg-muted">{display(line.unit)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ProductBlock({
  product,
  state,
  supplyNames,
  result,
}: {
  product: EntityRecord;
  state: ReconstructedBusinessState;
  supplyNames: Map<string, string>;
  result: VersionProductResult | undefined;
}) {
  const presentationNames = state.presentations
    .filter((presentation) => text(presentation.fields.productId) === product.id)
    .map((presentation) => text(presentation.fields.name))
    .filter((name): name is string => name !== null);
  const markup = text(product.fields.markupPercent);
  const recipeCount = state.recipe.filter(
    (line) => line.productId === product.id,
  ).length;

  return (
    <li className="space-y-3 rounded-2xl border border-border-default bg-surface-tint/50 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-base font-semibold text-fg">
          {display(product.fields.name)}
        </h3>
        <p className="text-sm tabular-nums text-fg-muted">
          {recipeCount === 1 ? "1 insumo" : `${recipeCount} insumos`} ·{" "}
          {presentationNames.length > 0
            ? presentationNames.join(", ")
            : "Sin presentaciones"}
        </p>
      </div>

      <dl className="grid gap-2 sm:grid-cols-3">
        <div className="rounded-2xl border border-border-default bg-surface px-3 py-2.5 text-sm">
          <dt className="text-xs font-semibold text-fg-muted">Rendimiento</dt>
          <dd className="mt-0.5 font-semibold tabular-nums text-fg">
            {yieldLabel(product.fields.yieldQuantity)}
          </dd>
        </div>
        <div className="rounded-2xl border border-border-default bg-surface px-3 py-2.5 text-sm">
          <dt className="text-xs font-semibold text-fg-muted">Capacidad mensual</dt>
          <dd className="mt-0.5 font-semibold tabular-nums text-fg">
            {capacityLabel(product.fields.monthlyCapacity)}
          </dd>
        </div>
        <div className="rounded-2xl border border-border-default bg-surface px-3 py-2.5 text-sm">
          <dt className="text-xs font-semibold text-fg-muted">Markup propio</dt>
          <dd className="mt-0.5 font-semibold tabular-nums text-fg">
            {markup !== null ? `${markup} %` : "—"}
          </dd>
        </div>
      </dl>

      <RecipeTable
        productId={product.id}
        state={state}
        supplyNames={supplyNames}
      />

      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 rounded-2xl border border-border-default bg-surface px-3 py-2.5 text-sm tabular-nums">
        <span className="text-fg-muted">Costo unitario:</span>
        <span className="font-semibold text-fg">
          {result?.unitCost ? formatARS(result.unitCost) : "—"}
        </span>
        <span className="text-fg-muted">· Precio sugerido:</span>
        <span className="font-semibold text-fg">
          {result?.suggestedPrice ? formatARS(result.suggestedPrice) : "—"}
        </span>
        {result?.unavailableCode && (
          <span className="text-xs text-fg-muted">
            (sin resultado: {result.unavailableCode})
          </span>
        )}
      </div>
    </li>
  );
}

function PeriodCostsCard({ lines }: { lines: EntityRecord[] }) {
  const byPeriod = new Map<string, EntityRecord[]>();
  for (const line of lines) {
    const period = text(line.fields.period) ?? "";
    const group = byPeriod.get(period) ?? [];
    group.push(line);
    byPeriod.set(period, group);
  }
  const periods = [...byPeriod.entries()].sort(([a], [b]) => a.localeCompare(b));

  if (periods.length === 0) {
    return (
      <Card title="Gastos del período">
        <p className="text-sm text-fg-muted">Sin gastos cargados en este punto.</p>
      </Card>
    );
  }

  return (
    <Card title="Gastos del período">
      <div className="space-y-4">
        {periods.map(([period, periodLines]) => {
          const total = sumMoney(
            periodLines
              .map((line) => text(line.fields.amountPeriod))
              .filter((amount): amount is string => amount !== null),
          );

          return (
            <div key={period || "sin-período"} className="space-y-2">
              {periods.length > 1 && (
                <h3 className="text-sm font-semibold text-fg">
                  {formatPeriodLabel(period)}
                </h3>
              )}
              <div className="max-w-full overflow-x-auto rounded-2xl border border-border-default bg-surface shadow-sm">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border-control bg-surface-tint">
                      <th scope="col" className="min-w-48 px-3 py-2.5 text-xs font-semibold tracking-wide text-fg-muted uppercase">
                        Concepto
                      </th>
                      <th
                        scope="col"
                        className="px-3 py-2.5 whitespace-nowrap text-right text-xs font-semibold tracking-wide text-fg-muted uppercase"
                      >
                        Importe del mes
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {periodLines.map((line) => (
                      <tr
                        key={line.id}
                        className="border-b border-border-default transition-colors last:border-0 hover:bg-surface-tint/70"
                      >
                        <td className="min-w-48 px-3 py-2.5 text-fg">
                          {display(line.fields.concept)}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap text-right tabular-nums text-fg">
                          {money(line.fields.amountPeriod)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-border-default bg-surface-tint">
                      <th
                        scope="row"
                        className="px-3 py-2.5 text-left font-semibold text-fg"
                      >
                        Total de gastos del período
                      </th>
                      <td className="px-3 py-2.5 whitespace-nowrap text-right text-lg font-bold tabular-nums text-brand-green-600">
                        {formatARS(total) || "—"}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

export function VersionStateView({
  state,
  results,
}: {
  state: ReconstructedBusinessState;
  results: VersionProductResult[];
}) {
  const supplyNames = nameMap(state.supplies);
  const supplies = state.supplies.filter(
    (supply) => text(supply.fields.kind) !== "packaging",
  );
  const packaging = state.supplies.filter(
    (supply) => text(supply.fields.kind) === "packaging",
  );
  const resultsByProduct = new Map(
    results.map((result) => [result.productId, result]),
  );
  const productNames = nameMap(state.products);
  const defaultMarkup = text(state.business?.defaultMarkupPercent);

  return (
    <div className="space-y-5">
      <Card title="Datos del negocio">
        {state.business === null ? (
          <p className="text-sm text-fg-muted">
            Sin datos del negocio cargados en este punto.
          </p>
        ) : (
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            {text(state.business.name) !== null && (
              <div className="flex justify-between gap-3 border-b border-border-default py-1">
                <dt className="text-fg-muted">Nombre del negocio</dt>
                <dd className="text-right font-semibold text-fg">
                  {display(state.business.name)}
                </dd>
              </div>
            )}
            <div className="flex justify-between gap-3 border-b border-border-default py-1">
              <dt className="text-fg-muted">Markup por defecto</dt>
              <dd className="text-right font-semibold text-fg">
                {defaultMarkup !== null ? `${defaultMarkup} %` : "—"}
              </dd>
            </div>
          </dl>
        )}
      </Card>

      <Card title="Insumos">
        <CatalogTable supplies={supplies} />
      </Card>

      <Card title="Packaging">
        <CatalogTable supplies={packaging} />
      </Card>

      <Card title="Productos y recetas">
        {state.products.length === 0 ? (
          <p className="text-sm text-fg-muted">Sin productos en este punto.</p>
        ) : (
          <ul className="space-y-4">
            {state.products.map((product) => (
              <ProductBlock
                key={product.id}
                product={product}
                state={state}
                supplyNames={supplyNames}
                result={resultsByProduct.get(product.id)}
              />
            ))}
          </ul>
        )}
      </Card>

      <Card title="Presentaciones y packaging">
        {state.presentations.length === 0 ? (
          <p className="text-sm text-fg-muted">
            Sin presentaciones en este punto.
          </p>
        ) : (
          <ul className="space-y-4">
            {state.presentations.map((presentation) => {
              const ownerName = productNames.get(
                text(presentation.fields.productId) ?? "",
              );
              const lines = state.packaging.filter(
                (line) => line.presentationId === presentation.id,
              );

              return (
                <li
                  key={presentation.id}
                  className="space-y-3 rounded-2xl border border-border-default bg-surface-tint/50 p-4"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-base font-semibold text-fg">
                      {display(presentation.fields.name)}
                    </h3>
                    <p className="text-sm tabular-nums text-fg-muted">
                      {display(presentation.fields.unitsPerPresentation)}{" "}
                      {text(presentation.fields.unitsPerPresentation) === "1"
                        ? "unidad por presentación"
                        : "unidades por presentación"}
                      {ownerName ? ` · ${ownerName}` : ""}
                    </p>
                  </div>
                  <dl className="grid gap-2 sm:grid-cols-2">
                    <div className="rounded-2xl border border-border-default bg-surface px-3 py-2.5 text-sm">
                      <dt className="text-xs font-semibold text-fg-muted">
                        Capacidad mensual
                      </dt>
                      <dd className="mt-0.5 font-semibold tabular-nums text-fg">
                        {capacityLabel(presentation.fields.monthlyCapacity)}
                      </dd>
                    </div>
                  </dl>
                  {lines.length === 0 ? (
                    <p className="text-sm text-fg-muted">
                      Sin packaging asociado.
                    </p>
                  ) : (
                    <div className="overflow-x-auto rounded-2xl border border-border-default bg-surface shadow-sm">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-surface-tint">
                          <tr className="border-b border-border-default">
                            <th
                              scope="col"
                              className="px-3 py-2.5 text-xs font-bold tracking-wide text-fg-muted uppercase"
                            >
                              Packaging
                            </th>
                            <th
                              scope="col"
                              className="px-3 py-2.5 text-right text-xs font-bold tracking-wide text-fg-muted uppercase"
                            >
                              Cantidad
                            </th>
                            <th
                              scope="col"
                              className="px-3 py-2.5 text-xs font-bold tracking-wide text-fg-muted uppercase"
                            >
                              Unidad
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border-default">
                          {lines.map((line) => (
                            <tr
                              key={`${line.presentationId}:${line.supplyId}`} className="transition-colors hover:bg-surface-tint/70"
                            >
                              <td className="px-3 py-3 text-fg">
                                {supplyNames.get(line.supplyId) ??
                                  "Packaging no disponible"}
                              </td>
                              <td className="px-3 py-3 text-right font-semibold tabular-nums text-fg">
                                {quantity(line.quantity)}
                              </td>
                              <td className="px-3 py-3 text-fg-muted">
                                {display(line.unit)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <PeriodCostsCard lines={state.periodCostLines} />
    </div>
  );
}
