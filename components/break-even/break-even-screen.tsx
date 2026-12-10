import type { ReactNode } from "react";
import Link from "next/link";

import type { BreakEvenView, BreakEvenViewRow } from "./break-even-values";

const actionClass =
  "inline-flex min-h-11 items-center justify-center rounded-[14px] bg-action-primary px-5 py-2 text-sm font-semibold text-on-action-primary hover:bg-action-primary-hover active:bg-action-primary-pressed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

function ProductRow({ row }: { row: BreakEvenViewRow }) {
  return (
    <tr
      className={`border-b border-border-control align-top last:border-0 ${
        row.hasNegativeContribution ? "bg-danger-subtle/40" : ""
      }`}
    >
      <th
        scope="row"
        className="sticky left-0 min-w-40 bg-surface px-3 py-4 text-left font-semibold text-fg"
      >
        <span className="flex flex-wrap items-center gap-2">
          {row.name}
          {row.hasNegativeContribution && (
            <span className="inline-flex items-center gap-1 rounded-full bg-danger px-2 py-0.5 text-[11px] font-semibold text-on-action-primary">
              <span aria-hidden="true">▲</span>
              Contribución cero o negativa
            </span>
          )}
        </span>
        {row.hasNegativeContribution && (
          <span className="mt-1 block text-xs font-normal text-danger">
            El precio no supera el costo variable.
          </span>
        )}
      </th>
      <td className="whitespace-nowrap px-3 py-4 text-right tabular-nums">
        <strong className="block text-fg">{row.quotaWhole}</strong>
        <span className="text-xs text-fg-muted">{row.quotaExact}</span>
      </td>
      <td className="whitespace-nowrap px-3 py-4 text-right tabular-nums">{row.contributionUnit}</td>
      <td className="whitespace-nowrap px-3 py-4 text-right tabular-nums">{row.price}</td>
      <td className="whitespace-nowrap px-3 py-4 text-right tabular-nums">{row.variableUnit}</td>
      <td className="whitespace-nowrap px-3 py-4 text-right tabular-nums">{row.marginPct}</td>
      <td className="whitespace-nowrap px-3 py-4 text-right tabular-nums">{row.mixPct}</td>
    </tr>
  );
}

export function BreakEvenScreen({ view, chart }: { view: BreakEvenView; chart?: ReactNode }) {
  return (
    <main className="px-4 py-10 sm:px-6">
      <div className="mx-auto w-full max-w-6xl space-y-8">
        <header>
          <p className="text-sm font-semibold tracking-wide text-brand-green-700 uppercase">
            Catálogo
          </p>
          <h1 className="mt-1 text-3xl font-bold text-fg sm:text-4xl">Punto de equilibrio</h1>
          <p className="mt-2 max-w-2xl text-base text-fg-muted">
            Conocé cuánto necesitás vender para cubrir los gastos del mes sin ganar ni perder.
          </p>
        </header>

        {view.banner && (
          <section
            aria-labelledby="break-even-status"
            className="flex flex-col gap-3 rounded-[16px] bg-warning-subtle p-4 text-sm sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <h2 id="break-even-status" className="font-semibold text-fg">
                {view.banner.title}
              </h2>
              <p className="mt-1 text-fg-muted">{view.banner.text}</p>
            </div>
            {view.banner.href && view.banner.action && (
              <Link href={view.banner.href} className={actionClass}>
                {view.banner.action}
              </Link>
            )}
          </section>
        )}

        {view.summary && (
          <section aria-labelledby="break-even-summary" className="space-y-4">
            <h2 id="break-even-summary" className="text-lg font-semibold text-fg">
              Resumen del mes
            </h2>
            <dl className="grid gap-4 sm:grid-cols-3">
              {[
                { label: "Gastos del mes", value: view.summary.expenses },
                { label: "Unidades para equilibrar", value: view.summary.units },
                {
                  label: "Equilibrio en ventas",
                  value: view.summary.sales,
                  hint: "No incluye comisiones por venta ni impuestos.",
                },
              ].map((card) => (
                <div key={card.label} className="rounded-3xl bg-surface p-5 shadow-sm">
                  <dt className="text-sm text-fg-muted">{card.label}</dt>
                  <dd className="mt-2 text-2xl font-bold text-fg tabular-nums">{card.value}</dd>
                  {card.hint && <p className="mt-1 text-xs text-fg-muted">{card.hint}</p>}
                </div>
              ))}
            </dl>
          </section>
        )}

        {chart}

        {view.rows.length > 0 && (
          <section aria-labelledby="break-even-table-heading" className="rounded-3xl bg-surface p-5 shadow-sm sm:p-6">
            <h2 id="break-even-table-heading" className="text-lg font-semibold text-fg">
              Equilibrio por producto
            </h2>
            <p className="mt-1 text-sm text-fg-muted">
              La cuota entera es la cantidad mínima a vender; debajo se conserva el cálculo exacto.
            </p>
            <details className="mt-4 rounded-[16px] border border-border-control px-4 py-3">
              <summary className="cursor-pointer text-sm font-semibold text-link focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
                ¿Cómo se calculó?
              </summary>
              <div className="mt-3 space-y-2 text-sm text-fg-muted">
                <p>
                  <strong className="text-fg">Mezcla</strong> = capacidad del producto ÷ capacidad
                  total.
                </p>
                <p>
                  <strong className="text-fg">Contribución</strong> = precio sugerido − costo
                  variable por unidad.
                </p>
                <p>
                  <strong className="text-fg">Unidades para equilibrar</strong> = gastos del mes ÷
                  contribución ponderada de la mezcla.
                </p>
                <p>
                  <strong className="text-fg">Cuota</strong> = unidades para equilibrar × mezcla. La
                  cuota entera se redondea hacia arriba porque no se vende una fracción de producto.
                </p>
                <p>
                  El cálculo no incluye comisiones por venta ni impuestos: son costos de vender,
                  fuera de este punto de equilibrio.
                </p>
              </div>
            </details>
            <div
              role="region"
              aria-labelledby="break-even-table-caption"
              tabIndex={0}
              className="mt-4 max-w-full overflow-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <table className="w-full border-separate border-spacing-0 text-sm">
                <caption id="break-even-table-caption" className="sr-only">
                  Cuota de equilibrio, contribución, precio, costo variable, margen y mezcla por producto
                </caption>
                <thead className="sticky top-0 z-10 bg-surface">
                  <tr className="border-b border-border-control">
                    {[
                      "Producto",
                      "Cuota (unidades)",
                      "Contribución (por unidad)",
                      "Precio sugerido",
                      "Costo variable (por unidad)",
                      "Margen real",
                      "Mezcla",
                    ].map((label, index) => (
                      <th
                        key={label}
                        scope="col"
                        className={`whitespace-nowrap px-3 py-3 font-semibold text-fg-muted ${index === 0 ? "sticky left-0 z-20 bg-surface text-left" : "text-right"}`}
                      >
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>{view.rows.map((row) => <ProductRow key={row.id} row={row} />)}</tbody>
              </table>
            </div>
          </section>
        )}

        {view.hasNegativeContribution && (
          <p className="rounded-[16px] bg-warning-subtle p-4 text-sm text-fg">
            Al menos un producto tiene contribución cero o negativa. El cálculo usa la mezcla completa;
            revisá los productos señalados.
          </p>
        )}

        {view.closingContribution && (
          <section aria-labelledby="closing-check" className="rounded-3xl bg-surface-tint p-5">
            <h2 id="closing-check" className="font-semibold text-fg">Prueba de cierre</h2>
            <p className="mt-1 text-sm text-fg-muted">
              Σ cuota exacta × contribución:{" "}
              <strong className="text-fg tabular-nums">{view.closingContribution}</strong>. Gastos del
              mes: <strong className="text-fg tabular-nums">{view.expenses}</strong>.
            </p>
          </section>
        )}

        {(view.exclusions.length > 0 || view.skippedNotices.length > 0) && (
          <section aria-labelledby="excluded-products" className="rounded-3xl bg-surface p-5 shadow-sm sm:p-6">
            <h2 id="excluded-products" className="text-lg font-semibold text-fg">Productos a revisar</h2>
            <ul className="mt-3 space-y-2">
              {view.exclusions.map((product) => (
                <li key={product.productId} className="text-sm text-fg-muted">
                  <strong className="text-fg">{product.name}:</strong> {product.message}{" "}
                  <Link href={product.href} className="font-semibold text-link underline underline-offset-2">
                    {product.action}
                  </Link>
                </li>
              ))}
              {view.skippedNotices.map((notice, index) => (
                <li key={`skipped-${index}`} className="text-sm text-fg-muted">
                  {notice}{" "}
                  <Link href="/products" className="font-semibold text-link underline underline-offset-2">
                    Ir a productos
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {view.rows.length > 0 && (
          <p className="text-xs text-fg-muted">
            Sin costos de venta: los precios no incluyen comisiones por venta ni impuestos.
          </p>
        )}
      </div>
    </main>
  );
}
