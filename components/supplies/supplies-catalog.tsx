"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type KeyboardEvent, type MouseEvent } from "react";

import { Button, buttonClassName } from "@/components/ui/button";
import { CatalogModal } from "@/components/ui/catalog-modal";
import { filterHref, type SearchParamsRecord } from "@/lib/pagination";
import type { SupplyKind } from "@/lib/schemas/supplies/fields";
import type { SupplyItem } from "@/lib/schemas/supplies/supplies";
import { nextSupplyTab } from "./tab-navigation";
import { SuppliesForm } from "./supplies-form";
import { SuppliesTable } from "./supplies-table";
import { useUrlSearchInput } from "./use-url-search-input";

type SuppliesCatalogProps = {
  supplies: SupplyItem[];
  counts: Record<SupplyKind, number>;
  kind: SupplyKind;
  q: string;
  page: number;
  searchParams: SearchParamsRecord;
  basePath: string;
};

const TAB_BASE =
  "min-h-10! rounded-xl! px-4! py-1.5! text-sm! font-semibold! transition! focus-visible:outline-2! focus-visible:outline-offset-2! focus-visible:outline-focus!";
const PANEL_ID = "supplies-panel";
const tabId = (tab: SupplyKind) => `supplies-tab-${tab}`;

// Client wrapper for the modal only. The list, the tabs and the search are
// driven by the URL so they filter the whole catalog before pagination: the
// client receives just the current page and never holds the full dataset.
export function SuppliesCatalog({
  supplies,
  counts,
  kind,
  q,
  page,
  searchParams,
  basePath,
}: SuppliesCatalogProps) {
  const router = useRouter();
  const [editing, setEditing] = useState<SupplyItem | null>(null);
  const [showForm, setShowForm] = useState(false);
  const tabRefs = useRef<Record<SupplyKind, HTMLAnchorElement | null>>({
    supply: null,
    packaging: null,
  });

  const { searchText, onSearchChange, clearSearch } = useUrlSearchInput({
    q,
    filterKey: kind,
    page,
    searchParams,
    basePath,
  });

  // Switching tabs clears the search, as it did before pagination: the label
  // and the rows always belong to the same kind. Both reset to page 1.
  const tabHref = (tab: SupplyKind) =>
    filterHref(basePath, searchParams, {
      kind: tab === "supply" ? undefined : tab,
      q: undefined,
    });

  // Roving tabindex: a tablist is one Tab stop; arrows, Home and End move
  // between tabs and select them (automatic activation, as the URL changes).
  const handleTabKeyDown = (
    event: KeyboardEvent<HTMLAnchorElement>,
    tab: SupplyKind,
  ) => {
    const target = nextSupplyTab(tab, event.key);
    if (!target) return;
    event.preventDefault();
    tabRefs.current[target]?.focus();
    if (target !== tab) {
      clearSearch();
      router.push(tabHref(target), { scroll: false });
    }
  };

  // A plain click follows the tab link, which drops `q`: the box empties with
  // it, even on the active tab. A modified click opens a new browser tab and
  // leaves this page, and its pending search, untouched.
  const handleTabClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    clearSearch();
  };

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
        kind === tab
          ? "bg-surface! text-fg! shadow-sm!"
          : "text-fg-muted! hover:bg-surface-tint! hover:text-fg!"
      }`,
    });

  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-col gap-3 rounded-2xl border border-border-default bg-surface p-3.5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label="Tipo de ítem"
          className="inline-flex max-w-full gap-1 overflow-x-auto rounded-xl border border-border-default bg-surface-tint p-1"
        >
          <Link
            ref={(node) => {
              tabRefs.current.supply = node;
            }}
            id={tabId("supply")}
            href={tabHref("supply")}
            role="tab"
            aria-selected={kind === "supply"}
            aria-controls={PANEL_ID}
            tabIndex={kind === "supply" ? 0 : -1}
            onClick={handleTabClick}
            onKeyDown={(event) => handleTabKeyDown(event, "supply")}
            className={tabClass("supply")}
          >
            Insumos ({counts.supply})
          </Link>
          <Link
            ref={(node) => {
              tabRefs.current.packaging = node;
            }}
            id={tabId("packaging")}
            href={tabHref("packaging")}
            role="tab"
            aria-selected={kind === "packaging"}
            aria-controls={PANEL_ID}
            tabIndex={kind === "packaging" ? 0 : -1}
            onClick={handleTabClick}
            onKeyDown={(event) => handleTabKeyDown(event, "packaging")}
            className={tabClass("packaging")}
          >
            Packaging ({counts.packaging})
          </Link>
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

      <section
        role="tabpanel"
        id={PANEL_ID}
        aria-labelledby={tabId(kind)}
        tabIndex={0}
        className="min-w-0 space-y-4 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
          <h2 className="text-lg font-semibold text-fg">{activeLabel}</h2>
          <p className="text-xs text-fg-muted tabular-nums">
            {supplies.length} {supplies.length === 1 ? "ítem" : "ítems"} en esta página
          </p>
        </div>

        {counts[kind] > 0 && (
          <div className="flex max-w-2xl flex-col gap-1">
            <label htmlFor="supplies-search" className="text-sm font-semibold text-fg-muted">
              Buscar
            </label>
            <input
              id="supplies-search"
              type="search"
              value={searchText}
              onChange={(event) => onSearchChange(event.target.value)}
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
          <p className="rounded-xl border border-border-default bg-surface-tint px-3.5 py-2.5 text-xs leading-5 text-fg-muted">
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
