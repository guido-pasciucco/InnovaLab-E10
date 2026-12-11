import type { ChartCell, ResolvedChart } from "@/lib/chat-datos/chart-spec";
import { formatARS } from "@/lib/money/format";

// How a value of a chart or table is written. Display only: nothing here is
// added up or compared, the numbers come already calculated by the database.
// Built from string operations, not Intl, so the output is the same on every
// machine (same reason as lib/money/format.ts).

const EMPTY = "—";
const GROUP_SEPARATOR = ".";
const DECIMAL_SEPARATOR = ",";

// "1234.50" as the driver returns a numeric column. Needs a fraction: a whole
// number written as text ("2024") is more likely a code or a year than money.
const DECIMAL_TEXT = /^-?\d+\.\d+$/;

type ChartFormat = ResolvedChart["format"];

// Format a tool declares for one column of its table, so the screen does not
// guess from the column name. Only for tables: charts keep their own format.
export const TABLE_COLUMN_FORMATS = ["currency", "units"] as const;
export type TableColumnFormat = (typeof TABLE_COLUMN_FORMATS)[number];

const COLUMN_LABELS: Readonly<Record<string, string>> = {
  amount: "Monto",
  amount_period: "Monto del período",
  business_id: "Identificador del negocio",
  average_price: "Precio promedio",
  avg_price: "Precio promedio",
  behavior: "Comportamiento",
  break_even_sales: "Ventas de equilibrio",
  break_even_units_whole: "Unidades de equilibrio",
  cantidad_productos: "Cantidad de productos",
  concept: "Concepto",
  count: "Cantidad",
  cost: "Costo",
  cost_unit: "Costo unitario",
  cuota: "Unidades",
  expense_count: "Cantidad de gastos",
  expenses_count: "Cantidad de gastos",
  id: "Identificador",
  indirect_cost: "Costo indirecto",
  month: "Mes",
  n: "Cantidad",
  name: "Nombre",
  monthly_capacity: "Capacidad mensual",
  period: "Período",
  presentation: "Presentación",
  presentation_name: "Presentación",
  presentacion: "Presentación",
  purchase_price: "Precio de compra",
  price: "Precio",
  precio: "Precio",
  product: "Producto",
  product_count: "Cantidad de productos",
  product_id: "Identificador del producto",
  product_name: "Producto",
  producto: "Producto",
  quantity: "Cantidad",
  cantidad: "Cantidad",
  recipe_cost: "Costo de receta",
  sales: "Ventas",
  sales_count: "Cantidad de ventas",
  status: "Estado",
  supply: "Insumo",
  supplier_id: "Identificador del proveedor",
  supply_name: "Insumo",
  total: "Total",
  total_amount: "Monto total",
  total_cost: "Costo total",
  total_products: "Total de productos",
  total_productos: "Total de productos",
  total_sales: "Ventas totales",
  traceability: "Relación con el producto",
  units: "Unidades",
  user_id: "Identificador del usuario",
  ventas: "Ventas",
  year: "Año",
};

const COLUMN_WORDS: Readonly<Record<string, string>> = {
  active: "vigente",
  amount: "monto",
  average: "promedio",
  avg: "promedio",
  behavior: "comportamiento",
  break: "equilibrio",
  by: "por",
  business: "negocio",
  category: "categoría",
  concept: "concepto",
  count: "cantidad",
  cost: "costo",
  costs: "costos",
  created: "creación",
  date: "fecha",
  expense: "gasto",
  expenses: "gastos",
  fixed: "fijo",
  gross: "bruto",
  id: "identificador",
  income: "ingreso",
  indirect: "indirecto",
  kind: "tipo",
  margin: "margen",
  max: "máximo",
  min: "mínimo",
  month: "mes",
  name: "nombre",
  net: "neto",
  period: "período",
  presentation: "presentación",
  price: "precio",
  product: "producto",
  products: "productos",
  quantity: "cantidad",
  revenue: "ingresos",
  row: "fila",
  sales: "ventas",
  state: "estado",
  status: "estado",
  supply: "insumo",
  supplies: "insumos",
  total: "total",
  traceability: "relación",
  type: "tipo",
  unit: "unidad",
  updated: "actualización",
  units: "unidades",
  supplier: "proveedor",
  value: "valor",
  variable: "variable",
  year: "año",
};

export function formatColumnLabel(column: string): string {
  const key = column.trim().replace(/([a-z])([A-Z])/g, "$1_$2").toLocaleLowerCase("es-AR");
  const knownLabel = COLUMN_LABELS[key];
  if (knownLabel) return knownLabel;

  const words = key
    .split(/[_\s]+/)
    .filter(Boolean)
    .map((word) => COLUMN_WORDS[word] ?? word);
  if (words.length === 0) return column;
  return words[0][0].toLocaleUpperCase("es-AR") + words[0].slice(1) + (words.length > 1 ? ` ${words.slice(1).join(" ")}` : "");
}

const NUMERIC_TEXT = /^-?\d+(\.\d+)?$/;

export function formatTableValue(value: ChartCell | undefined, format: TableColumnFormat): string {
  if (format === "currency") return formatChartValue(value, "currency");
  if (typeof value === "number") return Number.isFinite(value) ? `${decimalText(value)} u.` : EMPTY;
  if (typeof value === "string" && NUMERIC_TEXT.test(value)) return `${decimalText(Number(value))} u.`;
  return formatChartValue(value, "number");
}

const CURRENCY_COLUMNS = new Set([
  "amount",
  "amount_period",
  "amount_total",
  "purchase_price",
  "price",
  "cost",
  "cost_unit",
  "total_amount",
  "total_cost",
  "total_sales",
  "ventas",
]);

const CATEGORY_VALUES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  behavior: { fixed: "Fijo", variable: "Variable" },
  traceability: { direct: "Directo", indirect: "Indirecto" },
};

export function formatResultValue(
  value: ChartCell | undefined,
  column: string,
  format: ChartFormat,
  columnFormat?: TableColumnFormat,
): string {
  const normalizedColumn = column.replace(/([a-z])([A-Z])/g, "$1_$2").toLowerCase();
  if (typeof value === "string") {
    const localizedValue = CATEGORY_VALUES[normalizedColumn]?.[value.toLowerCase()];
    if (localizedValue) return localizedValue;
  }
  if (columnFormat) return formatTableValue(value, columnFormat);
  return formatChartValue(value, CURRENCY_COLUMNS.has(normalizedColumn) ? "currency" : format);
}

export function formatChartValue(value: ChartCell | undefined, format: ChartFormat): string {
  if (value === null || value === undefined) return EMPTY;
  if (typeof value === "boolean") return value ? "Sí" : "No";

  if (typeof value === "number") return formatNumber(value, format);
  if (format !== "number" && DECIMAL_TEXT.test(value)) return formatNumber(Number(value), format);
  return value;
}

function formatNumber(value: number, format: ChartFormat): string {
  if (!Number.isFinite(value)) return EMPTY;
  if (format === "currency") return formatARS(value.toFixed(2)) || EMPTY;
  const text = decimalText(value);
  return format === "percent" ? `${text} %` : text;
}

// Up to two decimals, no trailing zeros, dots for thousands, comma for decimals.
function decimalText(value: number): string {
  const fixed = value.toFixed(2);
  // A tiny negative rounds to "-0.00"; it reads as plain zero.
  if (Number(fixed) === 0) return "0";
  const [integer, fraction] = fixed.replace(/\.?0+$/, "").split(".");
  const sign = integer.startsWith("-") ? "-" : "";
  const grouped = integer.replace("-", "").replace(/\B(?=(\d{3})+(?!\d))/g, GROUP_SEPARATOR);
  return `${sign}${grouped}${fraction ? `${DECIMAL_SEPARATOR}${fraction}` : ""}`;
}
