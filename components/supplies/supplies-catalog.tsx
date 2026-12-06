"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button, buttonClassName } from "@/components/ui/button";
import { CatalogModal } from "@/components/ui/catalog-modal";
import { filterHref, type SearchParamsRecord } from "@/lib/pagination";
import type { SupplyKind } from "@/lib/schemas/supplies/fields";
import type { SupplyItem } from "@/lib/schemas/supplies/supplies";
import { SuppliesForm } from "./supplies-form";
import { SuppliesTable } from "./supplies-table";

type SuppliesCatalogProps = {
  supplies: SupplyItem[];
  counts: Record<SupplyKind, number>;
  kind: SupplyKind;
  q: string;
  searchParams: SearchParamsRecord;
  basePath: string;
};

const TAB_BASE =
  "min-h-10! rounded-[10px]! px-4! py-1.5! text-sm! font-semibold! transition! focus-visible:outline-2! focus-visible:outline-offset-2! focus-visible:outline-focus!";

// Client wrapper for the modal only. The list, the tabs and the search are
// driven by the URL so they filter the whole catalog before pagination: the
// client receives just the current page and never holds the full dataset.
export function SuppliesCatalog({
  supplies,
  counts,
  kind,
  q,
  searchParams,
  basePath,
}: SuppliesCatalogProps) {
  const router = useRouter();
  const [editing, setEditing] = useState<SupplyItem | null>(null);
  const [showForm, setShowForm] = useState(false);

  // Switching tabs clears the search, as it did before pagination: the label
  // and the rows always belong to the same kind. Both reset to page 1.
  const tabHref = (tab: SupplyKind) =>
    filterHref(basePath, searchParams, {
      kind: tab === "supply" ? undefined : tab,
      q: undefined,
    });

  const handleNew = () => {
    setEditing(null);
    setShowForm(true);
  };

  const handleEdit = (supply: SupplyItem) => {
    setEditing(supply);
    setShowForm(true);
  };

  const handleCancel = () => {
    setEditing(null);
    setShowForm(false);
  };

  const handleSaved = () => {
    setEditing(null);
    setShowForm(false);
  };

  const formKind = editing?.kind ?? kind;
  const activeLabel = kind === "packaging" ? "Packaging" : "Insumos";
  const formTitle = `${editing ? "Editar" : "Nuevo"} ${
    formKind === "packaging" ? "packaging" : "insumo"
  }`;
  const tabClass = (tab: SupplyKind) =>
    buttonClassName({
      variant: "ghost",
      size: "sm",
      className: `${TAB_BASE} ${
        kind === tab ? "bg-surface! text-fg! shadow-sm!" : "text-fg-muted! hover:text-fg!"
      }`,
    });

  return (
    <div className="min-w-0 space-y-4">
      <div
        role="tablist"
        aria-label="Tipo de ítem"
        className="inline-flex max-w-full gap-1 overflow-x-auto rounded-xl border border-border-default bg-surface p-1 shadow-sm"
      >
        <Link
          href={tabHref("supply")}
          role="tab"
          aria-selected={kind === "supply"}
          className={tabClass("supply")}
        >
          Insumos ({counts.supply})
        </Link>
        <Link
          href={tabHref("packaging")}
          role="tab"
          aria-selected={kind === "packaging"}
          className={tabClass("packaging")}
        >
          Packaging ({counts.packaging})
        </Link>
      </div>

      <section
        aria-label={`Lista de ${activeLabel.toLowerCase()}`}
        className="min-w-0 space-y-4"
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-fg">{activeLabel}</h2>
            <p className="mt-0.5 text-xs text-fg-muted">
              {supplies.length} {supplies.length === 1 ? "ítem" : "ítems"} en esta página
            </p>
          </div>
          <Button
            variant="primary"
            size="md"
            type="button"
            onClick={handleNew}
            className="min-h-10! shrink-0! rounded-xl! bg-action-primary! px-4! py-2! text-sm! font-semibold! text-on-action-primary! hover:bg-action-primary-hover! active:bg-action-primary-pressed! focus-visible:outline-2! focus-visible:outline-offset-2! focus-visible:outline-focus!"
          >
            + Nuevo
          </Button>
        </div>

        {counts[kind] > 0 && (
          <div className="flex max-w-2xl flex-col gap-1">
            <label htmlFor="supplies-search" className="text-sm font-semibold text-fg-muted">
              Buscar
            </label>
            <input
              id="supplies-search"
              type="search"
              value={q}
              onChange={(event) =>
                router.replace(
                  filterHref(basePath, searchParams, { q: event.target.value || undefined }),
                  { scroll: false },
                )
              }
              placeholder="Nombre, unidad de compra o unidad mínima…"
              className="min-h-10 w-full rounded-xl border border-border-control bg-surface px-3.5 py-2 text-sm text-fg placeholder:text-placeholder focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            />
          </div>
        )}

        <SuppliesTable
          supplies={supplies}
          kind={kind}
          onEdit={handleEdit}
          searchActive={q !== ""}
        />

        {counts[kind] > 0 && (
          <p className="text-xs text-fg-muted">
            El costo por unidad mínima se calcula automáticamente a partir de la cantidad y el precio de compra. No se cargan cuentas a mano.
          </p>
        )}
      </section>

      {showForm && (
        <CatalogModal title={formTitle} onClose={handleCancel}>
          <SuppliesForm
            key={`${formKind}-${editing?.id ?? "new"}`}
            kind={formKind}
            supply={editing}
            onCancel={handleCancel}
            onSaved={handleSaved}
          />
        </CatalogModal>
      )}
    </div>
  );
}
