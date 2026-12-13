import type { QueryView } from "./messages";

export type ResultPresentation = "scalar" | "list" | "table" | "chart";

export function resultPresentation(query: QueryView): ResultPresentation {
  if (query.chart) return "chart";
  if (query.columns.length === 1 && query.rows.length === 1) return "scalar";
  if (queryListColumns(query)) return "list";
  return "table";
}

export type QueryListColumns = { label: string; value?: string };

const COST_COLUMNS = new Set(["costo_variable_unitario", "variable_cost_unit_amount", "variable_cost_unit", "cost_unit"]);
const PRICE_COLUMNS = new Set(["precio", "price", "suggested_price", "precio_sugerido"]);

// Merge the actual unit cost from SQL with the suggested price from the live
// break-even calculation. Only these well-defined fields are combined, and
// ambiguous product-name matches leave the original results untouched.
export function combineCostAndSuggestedPrice(queries: readonly QueryView[]): QueryView[] {
  const costCandidates = queries.flatMap((query, index) => query.isProjection !== true && !query.chart
    ? query.columns.filter((column) => COST_COLUMNS.has(columnKey(column))).map((column) => ({ query, index, column }))
    : []);
  const priceCandidates = queries.flatMap((query, index) => query.isProjection === true && !query.chart
    ? query.columns.filter((column) => PRICE_COLUMNS.has(columnKey(column))).map((column) => ({ query, index, column }))
    : []);
  if (costCandidates.length !== 1 || priceCandidates.length !== 1) return [...queries];

  const cost = costCandidates[0];
  const price = priceCandidates[0];
  const costNameColumn = cost.query.columns.find((column) => PRIMARY_LABEL_COLUMNS.has(columnKey(column)));
  const priceNameColumn = price.query.columns.find((column) => PRIMARY_LABEL_COLUMNS.has(columnKey(column)));
  if (!costNameColumn || !priceNameColumn || cost.index === price.index) return [...queries];

  const rows: Record<string, unknown>[] = [];
  for (const costRow of cost.query.rows) {
    const productName = costRow[costNameColumn];
    if (typeof productName !== "string") return [...queries];
    const projectionMatches = matchingProjectionRows(price.query.rows, priceNameColumn, productName);
    if (projectionMatches === null) return [...queries];
    rows.push({
      [costNameColumn]: productName,
      [cost.column]: costRow[cost.column],
      precio_sugerido: projectionMatches[0]?.[price.column] ?? null,
    });
  }

  const combined: QueryView = {
    columns: [costNameColumn, cost.column, "precio_sugerido"],
    rows,
    truncated: cost.query.truncated || price.query.truncated,
    isProjection: true,
  };
  if (cost.query.sql) combined.sql = cost.query.sql;
  return queries.flatMap((query, index) => index === cost.index
    ? [combined]
    : index === price.index
      ? []
      : [query]);
}

function matchingProjectionRows(
  rows: readonly Record<string, unknown>[],
  productColumn: string,
  productName: string,
): Record<string, unknown>[] | null {
  const exact = rows.filter((row) => typeof row[productColumn] === "string" && normalize(String(row[productColumn])) === normalize(productName));
  if (exact.length > 0) return exact.length === 1 ? exact : null;
  const normalizedName = normalize(productName);
  const suffixMatches = rows.filter((row) => typeof row[productColumn] === "string" &&
    normalize(String(row[productColumn])).startsWith(`${normalizedName} `));
  return suffixMatches.length <= 1 ? suffixMatches : null;
}

export function queryListColumns(query: QueryView): QueryListColumns | null {
  if (query.columns.length === 1) return { label: query.columns[0] };
  if (query.columns.length !== 2) return null;
  const identifiers = query.columns.filter((column) => IDENTIFIER_COLUMNS.has(columnKey(column)));
  if (identifiers.length !== 1) return null;
  const label = identifiers[0];
  const value = query.columns.find((column) => column !== label);
  return value ? { label, value } : null;
}

// Remove only complete, exact repetitions. Matching names alone is unsafe:
// values and headers must agree with a tool result before model text is dropped.
export function removeRedundantQueryBlocks(text: string, queries: readonly QueryView[]): string {
  if (!text || !queries.length) return text;
  const blocks = text.split(/(\r?\n[\t ]*\r?\n+)/);
  let changed = false;
  const filtered = blocks.map((block) => {
    const table = readMarkdownTable(block);
    const catalogTable = table !== null && queries.some((query) => query.suppressMarkdownTables === true);
    if (table && (catalogTable || queries.some((query) => matchesQueryTable(table, query)) || matchesCompositeQueryTable(table, queries))) {
      changed = true;
      const lines = block.split(/\r?\n/);
      const start = lines.findIndex((line) => line.trim().startsWith("|") && line.trim().endsWith("|"));
      return lines.slice(0, start).join("\n");
    }
    const lines = block.split(/\r?\n/);
    const listStart = lines.findIndex((line) => readListItem(line) !== null);
    const listLines = listStart < 0 ? [] : lines.slice(listStart).filter((line) => line.trim());
    const items = listLines.map(readListItem);
    if (items.length && items.every(Boolean) && queries.some((query) => matchesQueryList(items as string[], query))) {
      changed = true;
      return lines.slice(0, listStart).join("\n");
    }
    return block;
  });
  return changed ? filtered.join("").replace(/\n{3,}/g, "\n\n").trim() : text;
}

type MarkdownTable = { headers: string[]; rows: string[][] };

function readMarkdownTable(block: string): MarkdownTable | null {
  const lines = block.split(/\r?\n/).map((line) => line.trim());
  // A title may precede a table in the same paragraph. Locate the first row,
  // then validate the whole table; preserve the title when removing it below.
  const start = lines.findIndex((line) => line.startsWith("|") && line.endsWith("|"));
  if (start < 0) return null;
  let end = start;
  while (end < lines.length && lines[end].startsWith("|") && lines[end].endsWith("|")) end += 1;
  const tableLines = lines.slice(start, end);
  if (tableLines.length < 3) return null;
  const cells = tableLines.map((line) => line.slice(1, -1).split("|").map((cell) => cell.trim()));
  const headers = cells[0];
  const separator = cells[1];
  if (!headers || !separator || headers.length < 1 || separator.length !== headers.length ||
      separator.some((cell) => !/^:?-{3,}:?$/.test(cell)) ||
      cells.slice(2).some((row) => row.length !== headers.length)) return null;
  // A table plus unrelated prose is not a duplicate block.
  if (lines.slice(end).some(Boolean)) return null;
  return { headers, rows: cells.slice(2) };
}

function matchesQueryTable(table: MarkdownTable, query: QueryView): boolean {
  if (!query.rows.length || table.headers.length !== query.columns.length || table.rows.length !== query.rows.length) return false;
  const columnIndexes = table.headers.map((header) => query.columns.findIndex((column) => sameColumn(header, column, query)));
  if (columnIndexes.some((index) => index < 0) || new Set(columnIndexes).size !== query.columns.length) return false;
  return table.rows.every((cells, rowIndex) => cells.every((cell, cellIndex) => {
    const column = query.columns[columnIndexes[cellIndex]];
    return sameValue(cell, query.rows[rowIndex]?.[column], column);
  }));
}

function matchesCompositeQueryTable(table: MarkdownTable, queries: readonly QueryView[]): boolean {
  if (!table.rows.length) return false;
  const labelIndex = table.headers.findIndex((header) => isProductHeader(header));
  if (labelIndex < 0) return false;
  const labelColumns = queries.flatMap((query) => query.columns
    .filter((column) => PRIMARY_LABEL_COLUMNS.has(columnKey(column)))
    .map((column) => ({ query, column })));
  const baseColumns = labelColumns.filter(({ query }) => query.isProjection !== true);
  if (!baseColumns.length) return false;

  const valueHeaders = table.headers.map((header, index) => ({ header, index })).filter(({ index }) => index !== labelIndex);
  const sources = valueHeaders.map(({ header }) => queries.flatMap((query) => query.columns
    .filter((column) => sameColumn(header, column, query))
    .map((column) => ({ query, column }))));
  if (sources.some((matches) => matches.length !== 1)) return false;

  return table.rows.every((cells) => {
    const name = cells[labelIndex];
    const baseMatch = baseColumns.some(({ query, column }) => query.rows.some((row) =>
      typeof row[column] === "string" && normalize(String(row[column])) === normalize(name)));
    if (!baseMatch) return false;

    return valueHeaders.every(({ index }, sourceIndex) => {
      const { query, column } = sources[sourceIndex][0];
      const exactRow = query.rows.find((row) => query.columns.some((candidate) =>
        PRIMARY_LABEL_COLUMNS.has(columnKey(candidate)) && namesCorrespond(row[candidate], name, query.isProjection === true)));
      if (!exactRow) return query.isProjection === true && isBlankCell(cells[index]);
      return sameValue(cells[index], exactRow[column], column);
    });
  });
}

function isProductHeader(header: string): boolean {
  return ["producto", "product", "product name", "product_name"].includes(normalize(header));
}

function namesCorrespond(value: unknown, tableName: string, allowSuffix: boolean): boolean {
  if (typeof value !== "string") return false;
  const normalizedValue = normalize(value);
  const normalizedName = normalize(tableName);
  return normalizedValue === normalizedName || (allowSuffix && normalizedValue.startsWith(`${normalizedName} `));
}

function isBlankCell(value: string): boolean {
  return ["", "-", "—", "–", "n a", "sin dato"].includes(normalize(value));
}

function matchesQueryList(items: readonly string[], query: QueryView): boolean {
  if (!query.rows.length || query.rows.length !== items.length || items.some((item) => hasSupplementaryMeaning(item))) return false;
  const labelColumn = query.columns.find((column) => PRIMARY_LABEL_COLUMNS.has(columnKey(column))) ??
    query.columns.find((column) => IDENTIFIER_COLUMNS.has(columnKey(column)));
  if (!labelColumn) return false;
  if (query.chart && items.every((item) => query.rows.some((row) =>
    typeof row[labelColumn] === "string" && normalize(item) === normalize(String(row[labelColumn]))))) return true;
  const available = [...query.rows];
  for (const item of items) {
    const matchIndex = available.findIndex((row) => {
      const label = row[labelColumn];
      if (typeof label !== "string" || !startsWithExactLabel(item, label)) return false;
      const suffix = item.slice(label.length);
      if (query.columns.length === 1) return normalize(suffix) === "";
      return suffixClaimsMatch(suffix, row, labelColumn, query.columns);
    });
    if (matchIndex < 0) return false;
    available.splice(matchIndex, 1);
  }
  return available.length === 0;
}

function startsWithExactLabel(item: string, label: string): boolean {
  const normalizedItem = normalize(item);
  const normalizedLabel = normalize(label);
  return normalizedItem === normalizedLabel || normalizedItem.startsWith(`${normalizedLabel} `);
}

function suffixClaimsMatch(suffix: string, row: Record<string, unknown>, labelColumn: string, columns: readonly string[]): boolean {
  const normalizedSuffix = normalize(suffix);
  if (!normalizedSuffix) return false;
  const numericClaims = suffix.match(/-?\d[\d.,]*/g) ?? [];
  for (const claim of numericClaims) {
    const claimValue = normalizeValue(claim, "amount");
    const matches = columns.some((column) => column !== labelColumn && isNumericColumn(column) &&
      normalizeValue(row[column], column) === claimValue);
    if (!matches) return false;
  }
  const knownCategories = ["fixed", "fijo", "fija", "variable", "direct", "directo", "indirect", "indirecto"];
  for (const category of knownCategories) {
    if (normalizedSuffix.split(" ").includes(category)) {
      const matches = columns.some((column) => column !== labelColumn && normalizeValue(row[column], column) === normalizeValue(category, column));
      if (!matches) return false;
    }
  }
  return numericClaims.length > 0 || knownCategories.some((category) => normalizedSuffix.split(" ").includes(category));
}

function hasSupplementaryMeaning(item: string): boolean {
  return /\b(falta|faltan|excluid|contribucion|advertencia|incompleto|revis|recomend|suger|no cubre)\b/.test(normalize(item));
}

function sameColumn(label: string, column: string, query?: QueryView): boolean {
  const normalizedLabel = canonicalColumnLabel(normalize(label));
  const normalizedColumn = canonicalColumnLabel(normalize(column));
  const normalizedDisplayColumn = canonicalColumnLabel(normalizeColumnLabel(column));
  if (normalizedLabel === normalizedColumn || normalizedLabel === normalizedDisplayColumn) return true;
  if (normalizedLabel === "costo variable unitario" && normalizedColumn === "costo variable unitario") return true;
  return normalizedLabel === "precio sugerido" && query?.isProjection === true && ["precio", "price"].includes(normalizedColumn);
}

function canonicalColumnLabel(label: string): string {
  if (label === "cvu") return "costo variable unitario";
  if (label === "presentacion") return "producto";
  return label;
}

function normalizeColumnLabel(column: string): string {
  const aliases: Record<string, string> = {
    amount_period: "monto", behavior: "comportamiento", traceability: "relacion",
    concept: "concepto", product: "producto", product_name: "producto", name: "nombre", price: "precio",
  };
  return normalize(aliases[column.toLowerCase()] ?? column);
}

function sameValue(left: unknown, right: unknown, column: string): boolean {
  return normalizeValue(left, column) === normalizeValue(right, column);
}

function normalizeValue(value: unknown, column: string): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  let text = String(value).trim();
  if (["fixed", "fijo"].includes(text.toLowerCase())) text = "fijo";
  if (["variable"].includes(text.toLowerCase())) text = "variable";
  if (["indirect", "indirecto"].includes(text.toLowerCase())) text = "indirecto";
  if (["direct", "directo"].includes(text.toLowerCase())) text = "directo";
  if (isNumericColumn(column) || /[$%]/.test(text)) {
    const numeric = text.replace(/[^\d,.-]/g, "");
    if (numeric === "" || !/\d/.test(numeric)) return "";
    const parsed = numeric.includes(",") ? Number(numeric.replace(/\./g, "").replace(",", ".")) : Number(numeric);
    if (Number.isFinite(parsed)) return String(parsed);
  }
  return normalize(text);
}

function isNumericColumn(column: string): boolean {
  return /amount|monto|price|precio|cost|costo|sales|ventas|quantity|cantidad|count|total|unit|cuota|yield|rendimiento|capacity|capacidad/i.test(column);
}

function normalize(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es-AR")
    .replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function columnKey(column: string): string {
  return column.trim().replace(/([a-z])([A-Z])/g, "$1_$2").toLocaleLowerCase("es-AR")
    .replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_+|_+$/g, "");
}

function readListItem(line: string): string | null {
  return line.match(/^\s*(?:[-*+]\s+|\d+[.)]\s+)(.+?)\s*$/)?.[1] ?? null;
}

const IDENTIFIER_COLUMNS = new Set([
  "name", "concept", "product", "product_name", "producto", "supply", "supply_name", "insumo",
  "presentation", "presentation_name", "presentacion", "gasto", "expense", "supplier", "supplier_name",
  "proveedor", "title", "label", "period", "periodo", "month", "mes", "date", "fecha", "year", "anio",
  "bucket", "range", "category", "categoria", "status", "estado", "expense_name", "product_label",
]);

const PRIMARY_LABEL_COLUMNS = new Set([
  "name", "concept", "product", "product_name", "producto", "supply", "supply_name", "insumo",
  "presentation", "presentation_name", "presentacion", "expense", "expense_name", "gasto",
  "supplier", "supplier_name", "proveedor", "title", "label", "product_label",
]);
