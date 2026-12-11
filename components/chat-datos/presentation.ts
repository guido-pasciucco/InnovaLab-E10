import type { QueryView } from "./messages";

export type ResultPresentation = "scalar" | "list" | "table" | "chart";

export function resultPresentation(query: QueryView): ResultPresentation {
  if (query.chart) return "chart";
  if (query.columns.length === 1 && query.rows.length === 1) return "scalar";
  if (queryListColumns(query)) return "list";
  return "table";
}

export type QueryListColumns = { label: string; value?: string };

// Compact two-column result sets (for example, expense and amount) read more
// naturally as a list. Richer results stay tables so their details are kept.
export function queryListColumns(query: QueryView): QueryListColumns | null {
  if (query.columns.length === 1) return { label: query.columns[0] };
  if (query.columns.length !== 2) return null;

  const identifiers = query.columns.filter((column) => IDENTIFIER_COLUMNS.has(column.toLowerCase()));
  if (identifiers.length !== 1) return null;
  const label = identifiers[0];
  const value = query.columns.find((column) => column !== label);
  return value ? { label, value } : null;
}

// The model can still return a row-by-row Markdown list even though the tool
// result is rendered below it. Drop only complete list blocks whose items map
// one-to-one to named rows; explanations and unrelated lists stay untouched.
export function removeRedundantQueryBlocks(text: string, queries: readonly QueryView[]): string {
  if (text === "" || queries.length === 0) return text;

  const blocks = text.split(/(\r?\n[\t ]*\r?\n+)/);
  let changed = false;
  const filtered = blocks.filter((block) => {
    const tableRows = readMarkdownTableRows(block);
    if (tableRows && matchesQueryRows(tableRows, queries)) {
      changed = true;
      return false;
    }

    const lines = block.split(/\r?\n/).filter((line) => line.trim() !== "");
    const items = lines.map(readListItem);
    if (items.length < 2 || items.some((item) => item === null)) return true;
    if (!matchesQueryRows(items as string[], queries)) return true;
    changed = true;
    return false;
  });

  return changed ? filtered.join("").replace(/\n{3,}/g, "\n\n").trim() : text;
}

function readMarkdownTableRows(block: string): string[] | null {
  const lines = block.split(/\r?\n/).map((line) => line.trim());
  if (lines.length < 4 || lines.some((line) => !line.startsWith("|") || !line.endsWith("|"))) return null;

  const rows = lines.map((line) => line.slice(1, -1).split("|").map((cell) => cell.trim()));
  const header = rows[0];
  const separator = rows[1];
  if (
    !header ||
    !separator ||
    header.length < 2 ||
    separator.length !== header.length ||
    separator.some((cell) => !/^:?-{3,}:?$/.test(cell)) ||
    rows.slice(2).some((row) => row.length !== header.length)
  ) {
    return null;
  }

  return rows.slice(2).map((row) => row.join(" "));
}

const IDENTIFIER_COLUMNS = new Set([
  "name",
  "concept",
  "product",
  "product_name",
  "producto",
  "supply",
  "supply_name",
  "insumo",
  "presentation",
  "presentation_name",
  "presentacion",
  "gasto",
  "expense",
  "supplier",
  "proveedor",
  "title",
  "label",
  "period",
  "periodo",
  "month",
  "mes",
  "date",
  "fecha",
  "year",
  "anio",
  "bucket",
  "range",
  "category",
  "categoria",
  "status",
  "estado",
]);

const NON_IDENTIFIERS = new Set([
  "fixed",
  "variable",
  "direct",
  "indirect",
  "fijo",
  "fija",
  "variable",
  "directo",
  "directa",
  "indirecto",
  "indirecta",
  "true",
  "false",
  "null",
]);

const SUPPLEMENTARY_LIST_MARKERS = [
  "falta",
  "faltan",
  "excluid",
  "afuera",
  "contribucion",
  "costo variable",
  "no cubre",
  "incomplet",
  "advertencia",
  "aument",
  "disminu",
  "compar",
  "revis",
  "recomend",
  "suger",
  "conviene",
  "porque",
  "mayor",
  "menor",
  "mas",
  "menos",
];

function readListItem(line: string): string | null {
  const match = line.match(/^\s*(?:[-*+]\s+|\d+[.)]\s+)(.+?)\s*$/);
  return match?.[1] ?? null;
}

function matchesQueryRows(items: readonly string[], queries: readonly QueryView[]): boolean {
  if (items.some((item) => isSupplementaryListItem(item))) return false;

  const names = queries
    .filter((query) => query.rows.length > 1)
    .flatMap((query) => {
      const identifierColumns = query.columns.filter((column) => IDENTIFIER_COLUMNS.has(column.toLowerCase()));
      return query.rows.map((row) =>
        identifierColumns
          .map((column) => row[column])
          .filter((value): value is string => typeof value === "string")
          .map(normalizeForMatch)
          .filter((value) => value.length >= 3 && !NON_IDENTIFIERS.has(value)),
      );
    })
    .filter((values) => values.length > 0);

  if (names.length < items.length) return false;

  const candidates = items.map((item) => {
    const normalizedItem = normalizeForMatch(item);
    return names.flatMap((values, index) =>
      values.some((value) => normalizedItem.includes(value)) ? [index] : [],
    );
  });
  if (candidates.some((matches) => matches.length === 0)) return false;

  const assignedRows = new Set<number>();
  const orderedCandidates = candidates
    .map((matches, itemIndex) => ({ matches, itemIndex }))
    .sort((left, right) => left.matches.length - right.matches.length);

  for (const { matches } of orderedCandidates) {
    const rowIndex = matches.find((index) => !assignedRows.has(index));
    if (rowIndex === undefined) return false;
    assignedRows.add(rowIndex);
  }

  return true;
}

function isSupplementaryListItem(item: string): boolean {
  const normalized = normalizeForMatch(item);
  return SUPPLEMENTARY_LIST_MARKERS.some((marker) => normalized.includes(marker));
}

function normalizeForMatch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("es-AR")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
