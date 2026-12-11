import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { buttonClassName } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/require-user";
import { buildHomeSummary, type HomePendingTask } from "@/lib/calc/homeSummary";
import { formatARS } from "@/lib/money/format";
import { searchParamValue, type SearchParamsRecord } from "@/lib/pagination";
import { costPeriodField } from "@/lib/schemas/costs/fields";
import { getBreakEvenService } from "@/lib/services/break-even";
import { listPeriodCostsService } from "@/lib/services/business-cost";
import { listChangesInRangeService } from "@/lib/services/change-log";
import { getPricingService } from "@/lib/services/pricing";
import { listProductsService } from "@/lib/services/products";
import { isSupplierOnlyService } from "@/lib/services/suppliers";
import { listAllSuppliesService } from "@/lib/services/supply-list";

import { currentMonth } from "../current-month";
import { getShellIdentity } from "../shell-identity";
import {
  buildMonthlyActivity,
  changeQueryRange,
  monthLabel,
  monthOptions,
  type ActivityEntry,
} from "./monthly-activity";

type InicioPageProps = { searchParams: Promise<SearchParamsRecord> };

// P07 — Inicio: landing of the private area after sign-in. A supplier account
// that never used the emprendedor side goes to its own panel instead.
export default async function InicioPage({ searchParams }: InicioPageProps) {
  const user = await requireUser();
  if (await isSupplierOnlyService(user.id)) redirect("/proveedor");

  const params = await searchParams;
  const { period: currentPeriod } = currentMonth();
  // The existing period field is the only validation: an odd URL value falls
  // back to the current month instead of breaking the page.
  const selectedPeriod =
    costPeriodField.optional().catch(undefined).parse(searchParamValue(params.period)) ?? currentPeriod;
  const { from, to } = changeQueryRange(selectedPeriod);

  const currentCostsPromise = listPeriodCostsService(user.id, { period: currentPeriod });

  const [identity, supplies, products, periodCosts, currentCosts, pricing, breakEven, changes] = await Promise.all([
    getShellIdentity(user.id),
    listAllSuppliesService(user.id),
    listProductsService(user.id),
    selectedPeriod === currentPeriod
      ? currentCostsPromise
      : listPeriodCostsService(user.id, { period: selectedPeriod }),
    currentCostsPromise,
    getPricingService(user.id),
    getBreakEvenService(user.id, { getPricing: getPricingService }),
    listChangesInRangeService(user.id, from, to),
  ]);
  const summary = buildHomeSummary({
    supplies,
    products,
    periodCostLineCount: currentCosts.lines.length,
    pricingRows: pricing.rows,
    skipped: pricing.skipped,
    breakEven,
  });
  const activity = buildMonthlyActivity({
    period: selectedPeriod,
    currentPeriod,
    expenseLineCount: periodCosts.lines.length,
    expenseTotal: periodCosts.total,
    changes,
    pendingTaskCount: summary.pendingTasks.length,
    allReady: summary.allReady,
  });
  const userName = identity.displayName.trim();

  return (
    <main className="min-w-0 px-4 py-6 sm:px-6 sm:py-8">
      <div className="mx-auto w-full max-w-6xl space-y-6">
        <header>
          <p className="text-sm font-semibold tracking-wide text-brand-green-700 uppercase">
            {identity.businessName || "Tu negocio"}
          </p>
          <h1 className="mt-1 text-[1.625rem] font-bold tracking-[-0.025em] text-fg sm:text-[1.75rem]">
            {userName ? `Hola, ${userName}` : "Hola"}
            <span aria-hidden="true"> 👋</span>
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-fg-muted sm:text-base">
            Acá tenés un resumen de tu negocio y los accesos para seguir cargando insumos, armar productos y ver
            los resultados.
          </p>
        </header>

        <section
          aria-labelledby="month-activity-title"
          className="space-y-5 rounded-3xl border border-border-default bg-surface p-4 shadow-sm sm:p-6"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-semibold tracking-wide text-brand-green-700 uppercase">
                {activity.isCurrentMonth ? "Mes actual" : "Historial"}
              </p>
              <h2 id="month-activity-title" className="mt-1 text-xl font-bold tracking-[-0.02em] text-fg sm:text-2xl">
                Actividad de {activity.label}
              </h2>
              <p className="mt-1 text-sm leading-6 text-fg-muted">
                Gastos, altas y cambios del mes consultado. Las tareas pendientes corresponden al estado actual del negocio.
              </p>
            </div>
            {activity.isCurrentMonth ? (
              <Link href="/period-costs" className={buttonClassName({ size: "sm" })}>
                Cargar gastos del mes
              </Link>
            ) : (
              <Link
                href="/inicio"
                className={buttonClassName({ variant: "outline", size: "sm" })}
              >
                Volver al mes actual
              </Link>
            )}
          </div>

          <nav aria-label="Consultar otro mes">
            <ul className="flex max-w-full gap-2 overflow-x-auto pb-1">
              {monthOptions(currentPeriod, selectedPeriod).map((period) => (
                <li key={period}>
                  <Link
                    href={`/inicio?period=${period}`}
                    aria-current={period === selectedPeriod ? "page" : undefined}
                    className={`inline-flex min-h-9 items-center whitespace-nowrap rounded-xl px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                      period === selectedPeriod
                        ? "bg-action-primary text-on-action-primary"
                        : "bg-surface-tint text-fg-muted hover:bg-action-tonal hover:text-link"
                    }`}
                  >
                    {monthLabel(period)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <dl className="grid gap-3 sm:grid-cols-3">
            <ActivityStat
              label="Gastos del mes"
              value={activity.expenseTotal}
              detail={
                activity.expenseCount === 1
                  ? "1 gasto registrado"
                  : `${activity.expenseCount} gastos registrados`
              }
            />
            <ActivityStat
              label="Altas y cambios"
              value={activity.savedCount}
              detail={`${activity.creationCount} altas · ${activity.updateCount} cambios`}
            />
            <ActivityStat
              label="Tareas pendientes hoy"
              value={activity.pendingTaskCount}
              detail={activity.allReady ? "Todo listo" : "Revisá lo que falta"}
            />
          </dl>

          {activity.entries.length > 0 ? (
            <ul className="space-y-2 border-t border-border-default pt-4 text-sm">
              {activity.entries.map((entry) => (
                <ActivityItem key={entry.id} entry={entry} />
              ))}
            </ul>
          ) : (
            <p className="border-t border-border-default pt-4 text-sm text-fg-muted">
              Sin movimientos registrados en este mes.
            </p>
          )}
        </section>

        <section
          aria-labelledby="first-steps-title"
          className="rounded-2xl border border-border-tonal bg-action-tonal p-4 sm:p-5"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 id="first-steps-title" className="text-sm font-semibold text-fg">
                <span aria-hidden="true">👋 </span>Primeros pasos
              </h2>
              <p className="mt-1 text-sm text-fg-muted">
                Te sugerimos empezar por cargar tus insumos y armar tus productos.
              </p>
            </div>
            <Link href="/supplies" className={buttonClassName({ size: "sm" })}>
              Cargar insumos
            </Link>
          </div>
        </section>

        <section aria-labelledby="quick-actions-title" className="space-y-3">
          <h2 id="quick-actions-title" className="text-base font-semibold text-fg">
            ¿Por dónde empezar?
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <QuickAction href="/supplies" icon="🧺" title="Cargar insumos">
              Registrá lo que comprás y su costo por unidad.
            </QuickAction>
            <QuickAction href="/products" icon="📦" title="Crear producto">
              Armá la receta con tus insumos y el rendimiento.
            </QuickAction>
            <QuickAction href="/period-costs" icon="💰" title="Cargar gastos del período">
              Registrá los gastos indirectos del período.
            </QuickAction>
            <QuickAction href="/precios" icon="🏷️" title="Ver precios">
              Revisá el recargo y el precio sugerido de cada producto.
            </QuickAction>
            <QuickAction href="/equilibrio" icon="📈" title="Ver el equilibrio">
              Conocé cuánto tenés que vender para cubrir los gastos.
            </QuickAction>
          </div>
        </section>

        <section aria-labelledby="summary-title" className="space-y-3">
          <h2 id="summary-title" className="text-base font-semibold text-fg">
            Tu negocio hoy
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Insumos" value={summary.supplyCount} detail={`y ${summary.packagingCount} de packaging`} />
            <StatCard
              label="Productos"
              value={summary.productCount}
              detail={`${summary.readyProductCount} con costo variable`}
            />
            <StatCard
              label="Gastos del período"
              value={summary.hasPeriodCosts ? formatARS(currentCosts.total) : "—"}
              detail={summary.hasPeriodCosts ? "en este período" : "cargalos en Gastos del período"}
            />
            <StatCard
              label="Equilibrio"
              value={
                summary.breakEvenReady && summary.breakEvenSales
                  ? formatARS(summary.breakEvenSales)
                  : "Pendiente"
              }
              detail={summary.breakEvenReady ? "ventas por mes para cubrir los gastos" : "faltan datos"}
              href={summary.breakEvenReady ? "/equilibrio" : undefined}
            />
          </div>
        </section>

        <section
          aria-labelledby="pending-tasks-title"
          className="rounded-2xl border border-border-default bg-surface p-4 shadow-sm sm:p-5"
        >
          <h2 id="pending-tasks-title" className="text-base font-semibold text-fg">
            Tareas pendientes
          </h2>
          <ul className="mt-3 space-y-2 text-sm text-fg-muted">
            {summary.pendingTasks.map((task) => (
              <TaskItem key={task.kind} task={task} />
            ))}
            {summary.allReady && (
              <li className="flex items-center gap-2">
                <span className="text-success" aria-hidden="true">
                  ●
                </span>
                Todo listo para ver el equilibrio.
              </li>
            )}
          </ul>
        </section>
      </div>
    </main>
  );
}

const FOCUS_RING = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

function plural(count: number, singular: string, pluralForm: string): string {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

function taskLink(task: HomePendingTask): { href: string; label: string } {
  switch (task.kind) {
    case "loadSupplies":
      return { href: "/supplies", label: "Cargar tus insumos y packaging" };
    case "createFirstProduct":
      return { href: "/products", label: "Crear tu primer producto y su receta" };
    case "addPresentations":
      return {
        href: "/products",
        label: `Agregar presentaciones a ${plural(task.count, "producto", "productos")} para que entre en el cálculo`,
      };
    case "completeRecipes":
      return {
        href: "/products",
        label: `Completar la receta y el rendimiento de ${plural(task.count, "producto", "productos")}`,
      };
    case "reviewUnavailableCosts":
      return {
        href: "/products",
        label: `Revisar ${plural(task.count, "producto cuyo costo no se puede calcular", "productos cuyo costo no se puede calcular")}`,
      };
    case "loadPeriodCosts":
      return { href: "/period-costs", label: "Cargar los gastos del período" };
    case "loadCapacity":
      return {
        href: task.href,
        label: `Cargar la capacidad mensual de ${plural(task.count, "presentación", "presentaciones")}`,
      };
    case "loadMarkup":
      return {
        href: "/precios",
        label: `Cargar el recargo de ${plural(task.count, "producto", "productos")}`,
      };
    case "reviewPrices":
      return {
        href: "/precios",
        label: "Revisar los precios: con los actuales no se llega al equilibrio",
      };
  }
}

function TaskItem({ task }: { task: HomePendingTask }) {
  const link = taskLink(task);
  return (
    <li className="flex items-center gap-2">
      <span className="text-warning" aria-hidden="true">
        ●
      </span>
      <Link href={link.href} className={`rounded text-link hover:underline ${FOCUS_RING}`}>
        {link.label}
      </Link>
    </li>
  );
}

function ActivityStat({ label, value, detail }: { label: string; value: ReactNode; detail: string }) {
  return (
    <div className="rounded-2xl bg-surface-tint p-4">
      <dt className="text-xs font-semibold tracking-wide text-fg-muted uppercase">{label}</dt>
      <dd className="mt-1 text-xl font-bold tracking-[-0.02em] text-fg tabular-nums">{value}</dd>
      <dd className="mt-1 text-xs text-fg-muted">{detail}</dd>
    </div>
  );
}

function ActivityItem({ entry }: { entry: ActivityEntry }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2">
      <span className="flex items-center gap-2 text-fg">
        <span className="size-2 rounded-full bg-action-primary" aria-hidden="true" />
        {entry.label}
      </span>
      <time className="text-fg-muted tabular-nums">{entry.when}</time>
    </li>
  );
}

function QuickAction({ href, icon, title, children }: { href: string; icon: string; title: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className={`space-y-1 rounded-2xl border border-border-default bg-surface p-4 hover:border-border-control hover:shadow-sm ${FOCUS_RING}`}
    >
      <p className="text-lg" aria-hidden="true">
        {icon}
      </p>
      <p className="text-sm font-semibold text-fg">{title}</p>
      <p className="text-sm text-fg-muted">{children}</p>
    </Link>
  );
}

function StatCard({
  label,
  value,
  detail,
  href,
}: {
  label: string;
  value: ReactNode;
  detail: string;
  href?: string;
}) {
  const content = (
    <>
      <p className="text-xs font-semibold tracking-wide text-fg-muted uppercase">{label}</p>
      <p className="mt-1 text-xl font-bold tracking-[-0.02em] text-fg tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-fg-muted">{detail}</p>
    </>
  );

  if (href) {
    return (
      <Link
        href={href}
        className={`block rounded-2xl border border-border-default bg-surface p-4 hover:border-border-control hover:shadow-sm ${FOCUS_RING}`}
      >
        {content}
      </Link>
    );
  }

  return <div className="rounded-2xl border border-border-default bg-surface p-4 shadow-sm">{content}</div>;
}
