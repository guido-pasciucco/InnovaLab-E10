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

  const projectionExtras = price.query.columns.filter((column) => column !== price.column && column !== priceNameColumn);
  const costKeys = new Set(cost.query.columns.map(columnKey));
  if (costKeys.has("precio_sugerido") || projectionExtras.some((column) => costKeys.has(columnKey(column)))) {
    return [...queries];
  }

  // Do not combine if a projected row has no unambiguous cost row. Keeping two
  // tables is preferable to silently losing a product or attaching wrong data.
  const everyProjectionHasCostRow = price.query.rows.every((priceRow) => {
    const name = priceRow[priceNameColumn];
    if (typeof name !== "string") return false;
    return cost.query.rows.filter((costRow) => {
      const costName = costRow[costNameColumn];
      return typeof costName === "string" && namesCorrespond(name, costName, true);
    }).length === 1;
  });
  if (!everyProjectionHasCostRow) return [...queries];

  const rows: Record<string, unknown>[] = [];
  for (const costRow of cost.query.rows) {
    const productName = costRow[costNameColumn];
    if (typeof productName !== "string") return [...queries];
    const projectionMatches = matchingProjectionRows(price.query.rows, priceNameColumn, productName);
    if (projectionMatches === null) return [...queries];
    const projectionRow = projectionMatches[0];
    const row: Record<string, unknown> = { ...costRow };
    if (projectionRow) {
      const projectedName = projectionRow[priceNameColumn];
      if (typeof projectedName === "string" && namesCorrespond(projectedName, productName, true)) {
        row[costNameColumn] = projectedName;
      }
      for (const column of projectionExtras) row[column] = projectionRow[column] ?? null;
    } else {
      for (const column of projectionExtras) row[column] = null;
    }
    row.precio_sugerido = projectionRow?.[price.column] ?? null;
    rows.push(row);
  }

  const displayCostColumns = cost.query.columns.map((column) =>
    column === costNameColumn ? "presentacion" : column,
  );
  const displayCostRows = rows.map((row) => {
    const displayRow: Record<string, unknown> = {};
    for (const column of cost.query.columns) {
      const displayColumn = column === costNameColumn ? "presentacion" : column;
      displayRow[displayColumn] = row[column];
    }
    for (const column of projectionExtras) displayRow[column] = row[column];
    displayRow.precio_sugerido = row.precio_sugerido;
    return displayRow;
  });
  const combined: QueryView = {
    columns: [...displayCostColumns, ...projectionExtras, "precio_sugerido"],
    rows: displayCostRows,
    truncated: cost.query.truncated || price.query.truncated,
    projectionColumns: [
      ...price.query.columns
        .filter((column) => column !== priceNameColumn)
        .map((column) => column === price.column ? "precio_sugerido" : column),
    ],
  };
  const formats = { ...cost.query.formats, ...price.query.formats };
  if (price.query.formats?.[price.column]) formats.precio_sugerido = price.query.formats[price.column];
  if (Object.keys(formats).length > 0) combined.formats = formats;
  const skipped = [...new Set([...(cost.query.skipped ?? []), ...(price.query.skipped ?? [])])];
  if (skipped.length > 0) combined.skipped = skipped;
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
    const capacityQuery = queries.find((query) => query.capacityOverview === true);
    if (capacityQuery) {
      const capacityBlock = removeExactCapacityListItems(block, capacityQuery);
      if (capacityBlock !== null) {
        changed ||= capacityBlock !== block;
        return capacityBlock;
      }
    }
    const table = readMarkdownTable(block);
    if (table && (queries.some((query) => matchesQueryTable(table, query)) || matchesCompositeQueryTable(table, queries))) {
      changed = true;
      const lines = block.split(/\r?\n/);
      const start = lines.findIndex((line) => line.trim().startsWith("|") && line.trim().endsWith("|"));
      return lines.slice(0, start).join("\n");
    }
    if (!table) {
      const rowFilteredBlock = removeExactQueryRowLines(block, queries);
      if (rowFilteredBlock !== null) {
        changed ||= rowFilteredBlock !== block;
        return rowFilteredBlock;
      }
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

function removeExactCapacityListItems(block: string, query: QueryView): string | null {
  const lines = block.split(/\r?\n/);
  const duplicateIndexes = new Set<number>();
  const listIndexes: number[] = [];
  const labelColumn = query.columns.find((column) => columnKey(column) === "presentacion");
  if (!labelColumn) return null;

  lines.forEach((line, index) => {
    const item = readListItem(line);
    if (item === null) return;
    listIndexes.push(index);
    const duplicate = query.rows.some((row) => {
      const label = row[labelColumn];
      if (typeof label !== "string" || !startsWithExactLabel(item, label)) return false;
      const suffix = item.slice(label.length);
      if (!normalize(suffix)) return true;
      if (query.columns.some((column) => normalize(String(row[column] ?? "")) === normalize(suffix))) return true;
      return suffixClaimsMatch(suffix, row, labelColumn, query.columns);
    });
    if (duplicate) duplicateIndexes.add(index);
  });

  if (listIndexes.length === 0 && lines.length === 1 && isCapacityListHeading(lines[0]) && query.rows.length > 0) return "";
  if (duplicateIndexes.size === 0) return null;
  const remainingItems = listIndexes.filter((index) => !duplicateIndexes.has(index));
  if (remainingItems.length > 0) {
    return lines.filter((_line, index) => !duplicateIndexes.has(index)).join("\n");
  }

  const firstList = listIndexes[0];
  const prefix = lines.slice(0, firstList);
  if (prefix.every((line) => line.trim() === "" || isCapacityListHeading(line))) return "";
  return prefix.join("\n");
}

function isCapacityListHeading(line: string): boolean {
  return /^(?:con|sin) capacidad(?: mensual)?(?: cargada)?:?$/i.test(normalize(line));
}

// Remove a model-authored line only when it contains a result label, every
// numeric claim matches that row, categorical claims agree, and the remaining
// words are just field names or list phrasing. Analytical prose stays visible.
function removeExactQueryRowLines(block: string, queries: readonly QueryView[]): string | null {
  const lines = block.split(/\r?\n/);
  const duplicateIndexes = new Set<number>();
  lines.forEach((line, index) => {
    if (queries.some((query) => matchesQueryRowText(line, query))) duplicateIndexes.add(index);
  });
  if (duplicateIndexes.size === 0) return null;
  const remaining = lines.filter((_line, index) => !duplicateIndexes.has(index));
  const capacityQuery = queries.find((query) => query.capacityOverview === true);
  if (capacityQuery && remaining.every((line) => line.trim() === "" || isCapacityListHeading(line))) return "";
  return remaining.join("\n");
}

function matchesQueryRowText(line: string, query: QueryView): boolean {
  const listItem = readListItem(line);
  const item = (listItem ?? line.trim()).replace(/\*{1,2}|`/g, "");
  const labelColumn = query.columns.find((column) => PRIMARY_LABEL_COLUMNS.has(columnKey(column))) ??
    query.columns.find((column) => IDENTIFIER_COLUMNS.has(columnKey(column)));
  if (!labelColumn || !item) return false;

  return query.rows.some((row) => {
    const label = row[labelColumn];
    if (typeof label !== "string") return false;
    const labelIndex = item.toLocaleLowerCase("es-AR").indexOf(label.toLocaleLowerCase("es-AR"));
    if (labelIndex < 0) return false;
    const outsideLabel = `${item.slice(0, labelIndex)} ${item.slice(labelIndex + label.length)}`;
    const normalizedOutsideLabel = normalize(outsideLabel);
    const numericClaims = outsideLabel.match(/-?\d[\d.,]*/g) ?? [];
    if (numericClaims.length === 0) return false;

    const numericColumns = query.columns.filter((column) => column !== labelColumn && isNumericColumn(column) && row[column] !== null && row[column] !== undefined);
    const expected = numericColumns.map((column) => normalizeValue(row[column], column));
    const claimed = numericClaims.map((claim) => normalizeValue(claim, "amount"));
    if (claimed.some((claim) => !expected.includes(claim)) || expected.some((value) => !claimed.includes(value))) return false;
    if (!categoryClaimsMatch(normalizedOutsideLabel, row, query.columns)) return false;

    const recognized = new Set([
      "a", "cada", "de", "del", "por", "para", "un", "una", "uno", "es", "son", "tiene", "tienen",
      "necesitas", "vender", "total", "importe", "monto", "periodo", "presentacion", "producto", "concepto",
      "costo", "costos", "variable", "unitario", "precio", "sugerido", "cvu", "cuota", "unidades", "unidad",
      "ventas", "venta", "fijo", "fija", "indirecto", "directo", "comportamiento", "relacion", "con",
      "capacidad", "mensual", "cargada", "cargado", "porcentaje", "margen", "ars", "pesos", "kg", "g", "gr",
      "ml", "l", "litro", "litros", "u", "h", "mes", "meses",
    ]);
    const unexplained = normalizedOutsideLabel.replace(/-?\d[\d.,]*/g, " ").split(" ").filter((word) => word && !recognized.has(word));
    return unexplained.length === 0;
  });
}

function categoryClaimsMatch(text: string, row: Record<string, unknown>, columns: readonly string[]): boolean {
  const words = text.split(" ");
  const dimensions = [
    {
      columns: new Set(["behavior", "comportamiento"]),
      values: new Map([["fixed", "fixed"], ["fijo", "fixed"], ["fija", "fixed"], ["variable", "variable"]]),
    },
    {
      columns: new Set(["traceability", "trazabilidad", "relacion"]),
      values: new Map([["direct", "direct"], ["directo", "direct"], ["indirect", "indirect"], ["indirecto", "indirect"]]),
    },
  ];

  return dimensions.every(({ columns: aliases, values }) => {
    const column = columns.find((candidate) => aliases.has(columnKey(candidate)));
    if (!column) return true;
    const categoryClaims = words.flatMap((word, index) => {
      if (!values.has(word)) return [];
      // "Costo variable" names a cost field; here "variable" is not a claim
      // about the expense's behavior.
      if (word === "variable" && ["costo", "costos"].includes(words[index - 1] ?? "")) return [];
      return [word];
    });
    if (categoryClaims.length === 0) return true;
    const expected = values.get(String(row[column] ?? "").toLocaleLowerCase("es-AR"));
    return expected !== undefined && categoryClaims.every((claim) => values.get(claim) === expected);
  });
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
  return ["producto", "presentacion", "product", "presentation", "product name", "product_name"].includes(normalize(header));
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
  const recognized = new Set([
    ...knownCategories,
    "a", "cada", "de", "del", "por", "una", "uno", "unidad", "unidades", "u", "kg", "g", "gr", "ml", "l",
    "litro", "litros", "peso", "pesos", "mes", "meses",
  ]);
  const unexplained = normalizedSuffix
    .replace(/-?\d[\d.,]*/g, " ")
    .split(" ")
    .filter((word) => word !== "" && !recognized.has(word));
  return numericClaims.length > 0 && unexplained.length === 0;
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
