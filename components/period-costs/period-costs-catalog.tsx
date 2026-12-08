"use client";

import { Button } from "@/components/ui/button";

import { useMemo, useState, useTransition } from "react";

import { removePeriodCostLine } from "@/app/(business)/period-costs/actions";
import { CatalogModal } from "@/components/ui/catalog-modal";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { normalizeForSearch } from "@/components/ui/normalize-search";
import { formatARSCompact } from "@/lib/money/format";
import { sumMoney } from "@/lib/money/sum";
import { formatPeriodLabel, type PeriodCostLineView } from "./period-costs-values";
import { PeriodCostsForm } from "./period-costs-form";
import { PeriodCostsTable } from "./period-costs-table";

type PeriodCostsCatalogProps = {
  period: string;
  lines: PeriodCostLineView[];
  // The server's sum, used until the first local mutation.
  total: string;
};

// Client wrapper of the Gastos del período screen (#285, redesigned in #389).
// It owns the list, the search, the single create/edit modal and the delete
// confirmation, the same way Insumos and Productos own theirs. The page shell
// (and its left sidebar) lives in the (business) layout, so this component only
// renders the catalog block.
export function PeriodCostsCatalog({
  period,
  lines: initialLines,
  total: initialTotal,
}: PeriodCostsCatalogProps) {
  const [lines, setLines] = useState(initialLines);
  const [total, setTotal] = useState(initialTotal);
  const [editing, setEditing] = useState<PeriodCostLineView | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PeriodCostLineView | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [isDeleting, startDelete] = useTransition();

  const query = normalizeForSearch(search);
  const filtered = useMemo(() => {
    if (!query) return lines;
    return lines.filter((line) =>
      normalizeForSearch(line.concept).includes(query),
    );
  }, [lines, query]);

  const totalText = lines.length > 0 ? formatARSCompact(total) || "—" : "—";
  const periodLabel = formatPeriodLabel(period);

  const refreshTotal = (next: PeriodCostLineView[]) => {
    setLines(next);
    setTotal(sumMoney(next.map((line) => line.amountPeriod)));
  };

  const handleNew = () => {
    setEditing(null);
    setShowForm(true);
    setError(null);
    setStatus(null);
  };

  const handleEdit = (line: PeriodCostLineView) => {
    setEditing(line);
    setShowForm(true);
    setError(null);
    setStatus(null);
  };

  const handleCancel = () => {
    setEditing(null);
    setShowForm(false);
  };

  const handleSaved = (saved: PeriodCostLineView) => {
    const exists = lines.some((line) => line.id === saved.id);
    refreshTotal(
      exists
        ? lines.map((line) => (line.id === saved.id ? saved : line))
        : [...lines, saved],
    );
    setEditing(null);
    setShowForm(false);
    setError(null);
    setStatus(
      exists
        ? "Gasto actualizado."
        : "Gasto guardado en tu período.",
    );
  };

  const handleDelete = (line: PeriodCostLineView) => {
    setError(null);
    setStatus(null);
    setPendingDelete(line);
  };

  const confirmDelete = () => {
    if (!pendingDelete) return;
    const line = pendingDelete;

    startDelete(async () => {
      const result = await removePeriodCostLine(line.id);

      if (!result.ok) {
        setError(result.message);
        setPendingDelete(null);
        return;
      }

      refreshTotal(lines.filter((item) => item.id !== line.id));
      setStatus(`«${line.concept}» se borró del período.`);
      setPendingDelete(null);
    });
  };

  const formTitle = `${editing ? "Editar" : "Nuevo"} gasto del período`;

  return (
    <div className="space-y-5">
      {error && (
        <p
          role="alert"
          className="rounded-[16px] bg-danger-subtle px-4 py-3 text-sm font-medium text-danger"
        >
          {error}
        </p>
      )}

      {status && (
        <p
          role="status"
          className="rounded-[16px] bg-success-subtle px-4 py-3 text-sm font-medium text-success"
        >
          {status}
        </p>
      )}

      <section aria-label="Resumen de gastos del período" className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-[24px] border border-border-default bg-surface p-5 shadow-sm">
          <p className="text-xs font-semibold tracking-wide text-fg-muted uppercase">
            Total del período
          </p>
          <p
            aria-label={`Total de gastos del período ${totalText}`}
            aria-live="polite"
            className="mt-2 text-3xl font-bold break-words text-brand-green-700 tabular-nums"
          >
            {totalText}
          </p>
          <p className="mt-1 text-sm text-fg-muted">{periodLabel}</p>
        </div>

        <div className="rounded-[24px] border border-border-default bg-surface p-5 shadow-sm">
          <p className="text-xs font-semibold tracking-wide text-fg-muted uppercase">
            Gastos cargados
          </p>
          <p className="mt-2 text-3xl font-bold text-fg tabular-nums">{lines.length}</p>
          <p className="mt-1 text-sm text-fg-muted">
            {lines.length === 1
              ? "concepto cargado en este período"
              : "conceptos cargados en este período"}
          </p>
        </div>
      </section>

      <section aria-label={`Gastos de ${periodLabel}`} className="min-w-0 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-fg">
              Gastos de {periodLabel}
            </h2>
            <p className="mt-0.5 text-xs text-fg-muted">
              {filtered.length} {filtered.length === 1 ? "gasto" : "gastos"}
              {query ? " con la búsqueda" : ""}
            </p>
          </div>
          <Button
            variant="primary"
            size="md"
            type="button"
            onClick={handleNew}
            disabled={isDeleting}
            className="shrink-0"
          >
            + Nuevo
          </Button>
        </div>

        <div
          role="note"
          className="flex flex-col gap-3 rounded-[16px] border border-border-tonal bg-surface-tint px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="text-sm text-fg">
            ¿Cargaste tu trabajo del mes? Tu sueldo también es un gasto del período: sumalo
            como un gasto más para que el cálculo te dé el número real.
          </p>
          <Button
            variant="outline"
            size="md"
            type="button"
            onClick={handleNew}
            disabled={isDeleting}
            className="w-full shrink-0 sm:w-auto"
          >
            Cargar mi sueldo
          </Button>
        </div>

        {lines.length > 0 && (
          <div className="flex flex-col gap-1">
            <label htmlFor="period-costs-search" className="text-sm font-semibold text-fg-muted">
              Buscar
            </label>
            <input
              id="period-costs-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Concepto del gasto…"
              className="min-h-11 w-full rounded-[10px] border border-border-control bg-surface px-4 py-2 text-base text-fg placeholder:text-placeholder focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            />
          </div>
        )}

        <PeriodCostsTable
          lines={filtered}
          busy={isDeleting}
          searchActive={query !== ""}
          onNew={handleNew}
          onClearSearch={() => setSearch("")}
          onEdit={handleEdit}
          onDelete={handleDelete}
        />
      </section>

      {showForm && (
        <CatalogModal
          title={formTitle}
          description={`Este gasto se guarda una sola vez para todo el catálogo y se suma al total de ${periodLabel}.`}
          onClose={handleCancel}
        >
          <PeriodCostsForm
            key={editing?.id ?? "new"}
            period={period}
            line={editing}
            onCancel={handleCancel}
            onSaved={handleSaved}
          />
        </CatalogModal>
      )}

      {pendingDelete && (
        <ConfirmDialog
          title="Borrar gasto"
          description={
            <>
              ¿Borrar «{pendingDelete.concept}» de {periodLabel}? Esta acción no se puede
              deshacer.
            </>
          }
          confirmLabel="Borrar"
          pendingLabel="Borrando…"
          pending={isDeleting}
          onConfirm={confirmDelete}
          onCancel={() => {
            if (!isDeleting) setPendingDelete(null);
          }}
        />
      )}
    </div>
  );
}
