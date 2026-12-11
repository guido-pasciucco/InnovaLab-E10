import { formatARS } from "@/lib/money/format";
import { currentPeriodKey } from "@/lib/services/business-cost";

import { formatPeriodLabel } from "@/components/period-costs/period-costs-values";

// Read-only view of a month for /inicio. It only rearranges data the page has
// already read through existing services: no new queries, fields or rules.

export type MonthlyChange = {
  changeSetId: string;
  entityType: string;
  occurredAt: Date;
  before: unknown;
  after: unknown;
};

export type MonthlyActivityInput = {
  period: string;
  currentPeriod: string;
  expenseLineCount: number;
  expenseTotal: string;
  changes: readonly MonthlyChange[];
  pendingTaskCount: number;
  allReady: boolean;
};

export type ActivityEntry = {
  id: string;
  label: string;
  when: string;
};

export type MonthlyActivity = {
  period: string;
  label: string;
  isCurrentMonth: boolean;
  expenseCount: number;
  expenseTotal: string;
  savedCount: number;
  creationCount: number;
  updateCount: number;
  pendingTaskCount: number;
  allReady: boolean;
  entries: readonly ActivityEntry[];
  hasActivity: boolean;
};

const ENTITY_LABELS: Record<string, string> = {
  Supply: "Insumo",
  Product: "Producto",
  PeriodCostLine: "Gasto del período",
  Presentation: "Presentación",
  ProductIngredient: "Ingrediente",
  PresentationPackaging: "Packaging",
  Business: "Negocio",
};

const DATE_FORMAT = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "America/Argentina/Buenos_Aires",
});

const DAY_MS = 24 * 60 * 60 * 1000;

// Widen the UTC range by a day on each side so no Argentina-month instant is
// lost; buildMonthlyActivity then filters with the canonical period key.
export function changeQueryRange(period: string): { from: Date; to: Date } {
  const [year, month] = period.split("-").map(Number);
  const from = Date.UTC(year, month - 1, 1) - DAY_MS;
  const to = Date.UTC(year, month, 1) + DAY_MS;
  return { from: new Date(from), to: new Date(to) };
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function monthLabel(period: string): string {
  return capitalize(formatPeriodLabel(period));
}

export function buildMonthlyActivity({
  period,
  currentPeriod,
  expenseLineCount,
  expenseTotal,
  changes,
  pendingTaskCount,
  allReady,
}: MonthlyActivityInput): MonthlyActivity {
  // The change log stores one row per field. One save (changeSetId) is one
  // visible action, even when it touched several fields.
  const sets = new Map<string, { id: string; entityType: string; occurredAt: Date; created: boolean }>();
  for (const change of changes) {
    if (currentPeriodKey(change.occurredAt) !== period) continue;
    const current = sets.get(change.changeSetId);
    const created = change.before === null;
    if (current) {
      current.created = current.created && created;
    } else {
      sets.set(change.changeSetId, {
        id: change.changeSetId,
        entityType: change.entityType,
        occurredAt: change.occurredAt,
        created,
      });
    }
  }

  const saved = [...sets.values()];
  const creationCount = saved.filter((set) => set.created).length;
  const entries = saved
    .slice()
    .sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime())
    .slice(0, 3)
    .map((set) => ({
      id: set.id,
      label: `${set.created ? "Alta" : "Cambio"} de ${ENTITY_LABELS[set.entityType] ?? "datos"}`,
      when: DATE_FORMAT.format(set.occurredAt),
    }));

  const expenseCount = expenseLineCount;
  return {
    period,
    label: monthLabel(period),
    isCurrentMonth: period === currentPeriod,
    expenseCount,
    expenseTotal: expenseCount > 0 ? formatARS(expenseTotal) : "—",
    savedCount: saved.length,
    creationCount,
    updateCount: saved.length - creationCount,
    pendingTaskCount,
    allReady,
    entries,
    hasActivity: expenseCount > 0 || saved.length > 0 || pendingTaskCount > 0,
  };
}

export function monthOptions(currentPeriod: string, selectedPeriod: string, count = 12): string[] {
  const [year, month] = currentPeriod.split("-").map(Number);
  const periods = Array.from({ length: count }, (_, index) => {
    const date = new Date(Date.UTC(year, month - 1 - index, 1));
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
  });
  return periods.includes(selectedPeriod) ? periods : [...periods, selectedPeriod].sort().reverse();
}
