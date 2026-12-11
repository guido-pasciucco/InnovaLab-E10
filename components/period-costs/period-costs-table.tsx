"use client";

import { Button } from "@/components/ui/button";
import { formatARSCompact } from "@/lib/money/format";
import type { PeriodCostLineView } from "./period-costs-values";

type PeriodCostsTableProps = {
  lines: PeriodCostLineView[];
  busy?: boolean;
  searchActive?: boolean;
  onNew: () => void;
  onClearSearch: () => void;
  onEdit: (line: PeriodCostLineView) => void;
  onDelete: (line: PeriodCostLineView) => void;
};

// Read-only table of the period expenses catalog (#285, redesigned in #389).
// It mirrors the Insumos/Productos lists: one card, a header row, one row per
// line with its actions on the right, and an empty state that explains what to
// do next. The period total lives in the summary above the table, so it is
// never repeated (and announced twice) here.
export function PeriodCostsTable({
  lines,
  busy = false,
  searchActive = false,
  onNew,
  onClearSearch,
  onEdit,
  onDelete,
}: PeriodCostsTableProps) {
  if (lines.length === 0) {
    return (
      <div className="rounded-[24px] border border-border-default bg-surface p-8 text-center shadow-sm">
        {searchActive ? (
          <>
            <p className="font-semibold text-fg">No encontramos gastos con esa búsqueda.</p>
            <p className="mt-1 text-sm text-fg-muted">Probá con otro concepto.</p>
            <Button
              variant="outline"
              size="md"
              type="button"
              onClick={onClearSearch}
              className="mt-4"
            >
              Limpiar búsqueda
            </Button>
          </>
        ) : (
          <>
            <p className="font-semibold text-fg">Todavía no cargaste gastos de este mes.</p>
            <p className="mt-1 text-sm text-fg-muted">
              Cargá el alquiler, los servicios u otro gasto fijo una sola vez para todo tu
              catálogo.
            </p>
            <Button variant="primary" size="md" type="button" onClick={onNew} className="mt-4">
              Cargar el primer gasto
            </Button>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-[24px] border border-border-default bg-surface shadow-sm">
      <table className="w-full min-w-[560px] text-left text-sm">
        <caption className="sr-only">
          Gastos cargados en el período, con su importe del mes y sus acciones
        </caption>
        <thead>
          <tr className="border-b border-border-control">
            <th
              scope="col"
              className="min-w-48 px-4 py-3 text-xs font-semibold tracking-wide text-fg-muted uppercase"
            >
              Concepto
            </th>
            <th
              scope="col"
              className="px-4 py-3 text-right text-xs font-semibold tracking-wide whitespace-nowrap text-fg-muted uppercase"
            >
              Importe del mes
            </th>
            <th
              scope="col"
              className="px-4 py-3 text-right text-xs font-semibold tracking-wide whitespace-nowrap text-fg-muted uppercase"
            >
              Acciones
            </th>
          </tr>
        </thead>
        <tbody>
          {lines.map((line) => (
            <tr
              key={line.id}
              className="border-b border-border-default transition-colors last:border-0 hover:bg-surface-tint/70"
            >
              <td className="min-w-48 px-4 py-3 font-medium break-words text-fg">
                {line.concept}
              </td>
              <td className="px-4 py-3 text-right whitespace-nowrap text-fg tabular-nums">
                {formatARSCompact(line.amountPeriod)}
              </td>
              <td className="px-4 py-3 text-right whitespace-nowrap">
                <div className="inline-flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onEdit(line)}
                    disabled={busy}
                    aria-label={`Editar ${line.concept}`}
                  >
                    Editar
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => onDelete(line)}
                    disabled={busy}
                    aria-label={`Borrar ${line.concept}`}
                  >
                    Borrar
                  </Button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
