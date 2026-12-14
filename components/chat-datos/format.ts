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
  amount_total: "Monto total",
  default_markup_percent: "Recargo predeterminado",
  decrement_percent: "Porcentaje de baja por ronda",
  delivery_terms: "Condiciones de entrega",
  issued_at: "Fecha de emisión",
  behavior: "Comportamiento",
  break_even_sales: "Ventas de equilibrio",
  break_even_units: "Unidades de equilibrio",
  break_even_units_whole: "Unidades de equilibrio",
  cantidad_productos: "Cantidad de productos",
  capacidad_mensual: "Capacidad mensual",
  concept: "Concepto",
  count: "Cantidad",
  cost: "Costo",
  cost_unit: "Costo unitario",
  costo_variable_unitario: "Costo variable unitario",
  recargo: "Recargo",
  created_at: "Fecha de creaci\u00f3n",
  currency: "Moneda",
  cuota: "Unidades",
  expense_count: "Cantidad de gastos",
  expense_name: "Gasto",
  expenses_count: "Cantidad de gastos",
  id: "Identificador",
  kind: "Tipo",
  indirect_cost: "Costo indirecto",
  line_total: "Total de la línea",
  markup_percent: "Recargo",
  month: "Mes",
  negotiation_requested_at: "Fecha de solicitud de negociación",
  n: "Cantidad",
  name: "Nombre",
  number: "Número",
  monthly_capacity: "Capacidad mensual",
  period: "Período",
  presentation: "Presentación",
  presentation_name: "Presentación",
  presentacion: "Presentación",
  units_per_presentation: "Unidades por presentación",
  purchase_price: "Precio de compra",
  purchase_quantity: "Cantidad de compra",
  purchase_unit: "Unidad de compra",
  payment_terms: "Condiciones de pago",
  reference_price: "Precio de referencia",
  round: "Ronda",
  round_count: "Cantidad de rondas",
  round_hours: "Horas por ronda",
  sku_or_slug: "Código interno",
  specs: "Especificaciones",
  starting_price: "Precio inicial",
  starts_at: "Fecha de inicio",
  ends_at: "Fecha de cierre",
  cancelled_at: "Fecha de cancelación",
  updated_at: "Última actualización",
  unit_price: "Precio unitario",
  total: "Total",
  variable_cost_unit_amount: "Costo variable unitario",
  variable_cost_status: "Estado del costo variable",
  yield_quantity: "Rendimiento",
  supplier_name: "Proveedor",
  tender_number: "N\u00famero de licitaci\u00f3n",
  tender_title: "Licitaci\u00f3n",
  offer_number: "N\u00famero de oferta",
  order_number: "N\u00famero de orden",
  date: "Fecha",
  price: "Precio",
  precio_sugerido: "Precio sugerido",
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
  supply_kind: "Tipo de insumo",
  estado_capacidad: "Estado de capacidad",
  supply: "Insumo",
  supplier_id: "Identificador del proveedor",
  supply_name: "Insumo",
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
  tender: "licitacion",
  tenders: "licitaciones",
  offer: "oferta",
  offers: "ofertas",
  award: "adjudicacion",
  awarded: "adjudicado",
  purchase: "compra",
  order: "orden",
  orders: "ordenes",
  draft: "borrador",
  drafts: "borradores",
  packaging: "envase",
  published: "publicado",
  valid: "vigente",
  expires: "vencimiento",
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
    .map((word) => COLUMN_WORDS[word]);
  if (words.length === 0) return column;
  if (words.some((word) => word === undefined)) return "Dato";
  const translated = words as string[];
  return translated[0][0].toLocaleUpperCase("es-AR") + translated[0].slice(1) + (translated.length > 1 ? ` ${translated.slice(1).join(" ")}` : "");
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
  "costo_variable_unitario",
  "total_amount",
  "total_cost",
  "total_sales",
  "line_total",
  "starting_price",
  "reference_price",
  "unit_price",
  "monto",
  "precio",
  "precio_sugerido",
  "variable_cost_unit_amount",
  "break_even_sales",
  "avg_price",
  "average_price",
  "total",
  "sales",
  "ventas",
]);

const CATEGORY_VALUES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  behavior: { fixed: "Fijo", variable: "Variable" },
  comportamiento: { fixed: "Fijo", variable: "Variable", fijo: "Fijo" },
  traceability: { direct: "Directo", indirect: "Indirecto" },
  trazabilidad: { direct: "Directo", indirect: "Indirecto", directo: "Directo", indirecto: "Indirecto" },
  variable_cost_status: { ready: "Disponible", missing: "Faltante", incomplete: "Incompleto" },
  kind: { supply: "Insumo", packaging: "Envase", product: "Producto" },
  supply_kind: { supply: "Insumo", packaging: "Envase" },
};

const PERCENT_COLUMNS = new Set([
  "percent", "percentage", "margin_percent", "default_markup_percent", "markup_percent", "decrement_percent",
  "recargo", "rate", "tasa", "porcentaje",
]);
const DATE_COLUMNS = new Set([
  "date", "created_at", "updated_at", "published_at", "due_date", "expires_at", "issued_at", "starts_at",
  "ends_at", "cancelled_at", "negotiation_requested_at",
]);
const DATE_TIME_COLUMNS = new Set([
  "created_at", "updated_at", "published_at", "issued_at", "starts_at", "ends_at", "cancelled_at",
  "negotiation_requested_at",
]);
const UNIT_SUFFIXES: Readonly<Record<string, string>> = {
  monthly_capacity: " u.", capacidad_mensual: " u.", units_per_presentation: " u.", round_hours: " h",
  round_count: " rondas",
};

export function formatResultValue(
  value: ChartCell | undefined,
  column: string,
  format: ChartFormat,
  columnFormat?: TableColumnFormat,
  row?: Readonly<Record<string, ChartCell>>,
): string {
  const normalizedColumn = column.replace(/([a-z])([A-Z])/g, "$1_$2").toLowerCase();
  if (typeof value === "string") {
    const localizedValue = CATEGORY_VALUES[normalizedColumn]?.[value.toLowerCase()];
    if (localizedValue) return localizedValue;
    if (DATE_TIME_COLUMNS.has(normalizedColumn) && value.includes("T")) return formatUtcDateTime(value);
    const dateParts = DATE_COLUMNS.has(normalizedColumn) ? value.match(/^(\d{4})-(\d{2})-(\d{2})$/) : null;
    if (dateParts) return `${dateParts[3]}/${dateParts[2]}/${dateParts[1]}`;
  }
  if (normalizedColumn === "purchase_quantity" && value !== null && value !== undefined && row && typeof row.purchase_unit === "string") {
    const quantity = formatChartValue(value, "number");
    return `${quantity} ${row.purchase_unit}`;
  }
  if (normalizedColumn === "round" && (typeof value === "number" || (typeof value === "string" && NUMERIC_TEXT.test(value)))) {
    const round = formatChartValue(value, "number");
    return `${round}.ª`;
  }
  if (columnFormat) return formatTableValue(value, columnFormat);
  const inferredFormat = CURRENCY_COLUMNS.has(normalizedColumn)
    ? "currency"
    : PERCENT_COLUMNS.has(normalizedColumn)
      ? "percent"
      : format;
  const formatted = formatChartValue(value, inferredFormat);
  return UNIT_SUFFIXES[normalizedColumn] && formatted !== EMPTY ? `${formatted}${UNIT_SUFFIXES[normalizedColumn]}` : formatted;
}

function formatUtcDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return `${new Intl.DateTimeFormat("es-AR", {
    timeZone: "UTC", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).format(date)} UTC`;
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
