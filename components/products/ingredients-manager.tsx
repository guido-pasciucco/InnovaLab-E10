"use client";

import { Button } from "@/components/ui/button";

import { useMemo, useState, useTransition } from "react";

import { deleteIngredient } from "@/app/(business)/products/[id]/ingredients/actions";
import { deriveProductCosts } from "@/lib/calc/deriveProductCosts";
import {
  toCatalogSupplies,
  type ProductItem,
  type ProductRecipeItem,
  type RecipeSupplyOption,
} from "@/lib/schemas/products/products";
import { CatalogModal } from "@/components/ui/catalog-modal";
import { IngredientForm } from "./ingredient-form";
import { VariableCostResult } from "./variable-cost-result";

type IngredientsManagerProps = {
  product: ProductItem;
  supplies: RecipeSupplyOption[];
};

export function IngredientsManager({ product, supplies }: IngredientsManagerProps) {
  const [editing, setEditing] = useState<ProductRecipeItem | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDeleting, startDelete] = useTransition();

  const catalog = useMemo(() => toCatalogSupplies(supplies), [supplies]);
  const derived = useMemo(
    () =>
      deriveProductCosts(
        {
          yieldQuantity: product.yieldQuantity,
          recipe: product.recipe.map(({ supplyId, quantity, unit }) => ({ supplyId, quantity, unit })),
        },
        catalog,
      ),
    [catalog, product.recipe, product.yieldQuantity],
  );

  const openForm = (line: ProductRecipeItem | null) => {
    setEditing(line);
    setShowForm(true);
    setStatus(null);
    setError(null);
  };

  const handleDelete = (line: ProductRecipeItem) => {
    setStatus(null);
    setError(null);
    startDelete(async () => {
      const result = await deleteIngredient(undefined, {
        productId: product.id,
        supplyId: line.supplyId,
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setStatus(`«${line.supplyName}» se quitó de la receta.`);
    });
  };

  return (
    <div className="space-y-6">
      {error && (
        <p role="alert" className="rounded-[16px] bg-danger-subtle px-4 py-3 text-sm font-medium text-danger">
          {error}
        </p>
      )}
      {status && (
        <p role="status" className="rounded-[16px] bg-success-subtle px-4 py-3 text-sm font-medium text-success">
          {status}
        </p>
      )}

      <VariableCostResult
        costs={derived.costs}
        unavailableCode={derived.unavailableCode}
      />

      <section aria-label="Ingredientes" className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-lg font-semibold text-fg">Ingredientes ({product.recipe.length})</h2>
          <Button
            variant="primary"
            size="md"
            type="button"
            onClick={() => openForm(null)}
            disabled={isDeleting || supplies.length === 0}
            className="min-h-11! shrink-0! rounded-[14px]! bg-action-primary! px-5! py-2! text-sm! font-semibold! text-on-action-primary! hover:bg-action-primary-hover! active:bg-action-primary-pressed! focus-visible:outline-2! focus-visible:outline-offset-2! focus-visible:outline-focus! disabled:cursor-not-allowed! disabled:opacity-50!"
          >
            + Nuevo
          </Button>
        </div>

        {supplies.length === 0 && (
          <p className="rounded-[16px] bg-warning-subtle px-4 py-3 text-sm text-fg">
            Todavía no tenés insumos. <a href="/supplies" className="font-semibold text-link underline-offset-2">Cargá tu catálogo</a>.
          </p>
        )}

        {product.recipe.length === 0 ? (
          <div className="rounded-[24px] bg-surface p-8 text-center shadow-sm">
            <p className="text-fg-muted">Todavía no cargaste ingredientes.</p>
            <p className="mt-1 text-sm text-fg-muted">
              El producto se guarda igual; sin receta no tiene costo variable.
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-[16px] border border-border-default">
            <div className="hidden grid-cols-[1fr_110px_150px_auto] gap-3 border-b border-border-default bg-surface-tint px-3 py-2 sm:grid">
              <span className="text-xs font-bold tracking-wide text-fg-muted uppercase">Insumo</span>
              <span className="text-xs font-bold tracking-wide text-fg-muted uppercase">Cantidad</span>
              <span className="text-xs font-bold tracking-wide text-fg-muted uppercase">Unidad</span>
              <span className="sr-only">Acciones</span>
            </div>
            <div className="divide-y divide-border-default">
              {product.recipe.map((line) => (
                <div
                  key={line.supplyId}
                  className="grid gap-3 p-3 sm:grid-cols-[1fr_110px_150px_auto] sm:items-center"
                >
                  <span className="min-w-0 break-words font-medium text-fg">{line.supplyName}</span>
                  <span className="text-fg-muted">{line.quantity}</span>
                  <span className="text-fg-muted">{line.unit}</span>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" type="button" onClick={() => openForm(line)} disabled={isDeleting}>
                      Editar
                    </Button>
                    <Button variant="danger" size="sm" type="button" onClick={() => handleDelete(line)} disabled={isDeleting}>
                      Quitar
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {showForm && (
        <CatalogModal
          title={editing ? `Editar ${editing.supplyName}` : "Nuevo ingrediente"}
          description="Se valida contra tu catálogo de insumos."
          onClose={() => {
            setShowForm(false);
            setEditing(null);
          }}
          size="md"
        >
          <IngredientForm
            productId={product.id}
            yieldQuantity={product.yieldQuantity}
            line={editing}
            supplies={supplies}
            onCancel={() => {
              setShowForm(false);
              setEditing(null);
            }}
            onSaved={() => {
              setShowForm(false);
              setEditing(null);
              setStatus(editing ? "Ingrediente actualizado." : "Ingrediente guardado.");
            }}
          />
        </CatalogModal>
      )}
    </div>
  );
}
