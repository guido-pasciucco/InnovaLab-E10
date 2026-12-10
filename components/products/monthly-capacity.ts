// Monthly capacity presentation rules (#340). Pure helpers shared by the
// presentation list, the products list and the version snapshot, so all use the
// same definition of "missing" without duplicating it in the JSX.

export const MONTHLY_CAPACITY_EMPTY_LABEL = "Sin cargar";

export type MonthlyCapacityValue = string | number | null | undefined;

// NULL/undefined means "not loaded". Zero is a valid saved value, distinct from
// empty: the user explicitly said they do not plan to make any this month.
export function isMonthlyCapacityMissing(value: MonthlyCapacityValue): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === "number") return false;

  return value.trim() === "";
}

export function formatMonthlyCapacity(
  value: number | null | undefined,
): string {
  if (value === null || value === undefined) return MONTHLY_CAPACITY_EMPTY_LABEL;

  const trimmed = String(value).trim();
  if (trimmed === "") return MONTHLY_CAPACITY_EMPTY_LABEL;

  const numeric = Number(trimmed);
  return Number.isFinite(numeric) ? String(numeric) : String(value);
}

// Total shown in the products list: capacity × units per presentation, summed
// across the product's presentations. When some capacity is still missing the
// total is partial and the label says how many presentations are pending.
export function formatMonthlyCapacityTotal(
  totalUnits: string | null,
  missingCapacityCount: number,
): string {
  if (totalUnits === null) return MONTHLY_CAPACITY_EMPTY_LABEL;

  const base = `${totalUnits} ${totalUnits === "1" ? "unidad" : "unidades"}`;
  if (missingCapacityCount === 0) return base;

  return `${base} · falta cargar ${missingCapacityCount} ${
    missingCapacityCount === 1 ? "presentación" : "presentaciones"
  }`;
}
