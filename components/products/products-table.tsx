"use client";

import Link from "next/link";

import { Button, buttonClassName } from "@/components/ui/button";
import type { ProductItem } from "@/lib/schemas/products/products";
import type { PresentationSummaries } from "@/lib/schemas/presentations/presentations";
import { formatMonthlyCapacityTotal } from "./monthly-capacity";

type ProductsTableProps = {
  products: ProductItem[];
  presentationSummaries?: PresentationSummaries;
  busy?: boolean;
  searchActive?: boolean;
  onView: (product: ProductItem) => void;
  onEdit: (product: ProductItem) => void;
  onDelete: (product: ProductItem) => void;
};

// Same list pattern as the supplies catalog: one card, a header row and one row
// per product with its actions on the right. Products add "Ver receta" because
// the recipe is their detail view, and "Presentaciones" opens P12 (#298).
export function ProductsTable({
  products,
  presentationSummaries = {},
  busy = false,
  searchActive = false,
  onView,
  onEdit,
  onDelete,
}: ProductsTableProps) {
  if (products.length === 0) {
    return (
      <div className="rounded-2xl border border-border-default bg-surface p-6 text-center shadow-sm">
        {searchActive ? (
          <>
            <p className="text-fg-muted">No encontramos productos con esa búsqueda.</p>
            <p className="mt-1 text-sm text-fg-muted">Probá con otra palabra.</p>
          </>
        ) : (
          <>
            <p className="text-fg-muted">Todavía no cargaste ningún producto.</p>
            <p className="mt-1 text-sm text-fg-muted">
              Tocá &ldquo;+ Nuevo&rdquo; para ponerle nombre y armar su receta.
            </p>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-full overflow-x-auto rounded-2xl border border-border-default bg-surface shadow-sm">
      <table className="w-full min-w-[760px] text-left text-sm">
        <thead>
          <tr className="border-b border-border-control bg-surface-tint">
            <th scope="col" className="min-w-48 px-3 py-2.5 text-xs font-semibold tracking-wide text-fg-muted uppercase">
              Nombre
            </th>
            <th
              scope="col"
              className="px-3 py-2.5 whitespace-nowrap text-xs font-semibold tracking-wide text-fg-muted uppercase"
            >
              Capacidad mensual
            </th>
            <th scope="col" className="px-3 py-2.5 whitespace-nowrap text-xs font-semibold tracking-wide text-fg-muted uppercase">
              Receta
            </th>
            <th scope="col" className="min-w-40 px-3 py-2.5 text-xs font-semibold tracking-wide text-fg-muted uppercase">
              Presentaciones
            </th>
            <th
              scope="col"
              className="px-3 py-2.5 whitespace-nowrap text-right text-xs font-semibold tracking-wide text-fg-muted uppercase"
            >
              Acciones
            </th>
          </tr>
        </thead>
        <tbody>
          {products.map((product) => {
            const summary = presentationSummaries[product.id];

            return (
              <tr key={product.id} className="border-b border-border-default transition-colors last:border-0 hover:bg-surface-tint/70">
              <td className="min-w-48 px-3 py-2.5 font-medium text-fg">{product.name}</td>
              <td className="px-3 py-2.5 whitespace-nowrap tabular-nums text-fg-muted">
                {formatMonthlyCapacityTotal(
                  summary?.totalUnits ?? null,
                  summary?.missingCapacityCount ?? 0,
                )}
              </td>
              <td className="px-3 py-2.5 whitespace-nowrap tabular-nums text-fg-muted">
                {product.recipe.length === 1
                  ? "1 insumo"
                  : `${product.recipe.length} insumos`}
              </td>
              <td className="min-w-40 px-3 py-2.5 text-fg-muted">
                {summary?.names.join(", ") || "Sin presentaciones"}
              </td>
              <td className="px-3 py-2.5 whitespace-nowrap text-right">
                <div className="inline-flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onView(product)}
                    disabled={busy}
                    aria-label={`Ver receta de ${product.name}`}
                  >
                    Ver receta
                  </Button>
                  <Link
                    href={`/products/${product.id}/ingredients`}
                    aria-label={`Ingredientes de ${product.name}`}
                    className={buttonClassName({ variant: "outline", size: "sm" })}
                  >
                    Ingredientes
                  </Link>
                  <Link
                    href={`/products/${product.id}/presentations`}
                    aria-label={`Presentaciones de ${product.name}`}
                    className={buttonClassName({ variant: "outline", size: "sm" })}
                  >
                    Presentaciones
                  </Link>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onEdit(product)}
                    disabled={busy}
                    aria-label={`Editar ${product.name}`}
                  >
                    Editar
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => onDelete(product)}
                    disabled={busy}
                    aria-label={`Borrar ${product.name}`}
                  >
                    Borrar
                  </Button>
                </div>
              </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
