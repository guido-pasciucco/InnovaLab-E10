import { z } from "zod";

// Shared offset/limit pagination contract (pattern defined for list views).
// Pure and universal: no Next, no Drizzle, no server-only. Pages parse the URL
// with `parsePaginationParams`, services validate the structured input with
// `paginationSchema`, and links are built with `paginationHref`.
//
// The URL is the source of truth: `?page=1&pageSize=20`. Everything else in
// the query string is a filter owned by the page and must be preserved by the
// prev/next links.

export const DEFAULT_PAGE = 1;
export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;
// Deepest page a list serves. Keeps `offset` far below the database integer
// limit, so a hand-edited `?page=` can never turn into a failing query.
export const MAX_PAGE = 10_000;

// Next.js hands `searchParams` as `Promise<Record<string, string | string[] | undefined>>`.
export type SearchParamsRecord = Record<string, string | string[] | undefined>;

// Structured input accepted by services. The server re-validates here: a URL
// parser is not the only door into a service (tests and future callers pass
// values directly), and `pageSize` must never reach the query unbounded.
export const paginationSchema = z.object({
  page: z.number().int().min(1).max(MAX_PAGE),
  pageSize: z.number().int().min(1).max(MAX_PAGE_SIZE),
});
export type PaginationParams = z.infer<typeof paginationSchema>;

// Offset is derived, never trusted from the caller.
export type Pagination = PaginationParams & { offset: number };

export type Paginated<T> = {
  items: T[];
  page: number;
  pageSize: number;
  hasMore: boolean;
};

// A repeated key (`?page=1&page=2`) is ambiguous: drop it and fall back to the
// default. A single value is used as-is, even when it looks like an array.
export function searchParamValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value.length === 1 ? value[0] : undefined;
  return value;
}

// Untrusted URL values are normalized, not thrown: an odd URL must not break
// the page. Invalid, missing, negative, fractional and out-of-range values all
// fall back to the defaults, so `page` stays between 1 and MAX_PAGE and
// `pageSize` between 1 and 100.
export const paginationSearchParamsSchema = z.object({
  page: z.coerce.number().int().min(1).max(MAX_PAGE).catch(DEFAULT_PAGE),
  pageSize: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).catch(DEFAULT_PAGE_SIZE),
});

export function parsePaginationParams(searchParams: SearchParamsRecord): Pagination {
  const { page, pageSize } = paginationSearchParamsSchema.parse({
    page: searchParamValue(searchParams.page),
    pageSize: searchParamValue(searchParams.pageSize),
  });

  return { page, pageSize, offset: (page - 1) * pageSize };
}

// Services read `pageSize + 1` rows to learn whether another page exists without
// a count(*). The extra row is dropped here; `hasMore` records that it existed.
export function toPaginated<T>(rows: T[], params: PaginationParams): Paginated<T> {
  return {
    items: rows.slice(0, params.pageSize),
    page: params.page,
    pageSize: params.pageSize,
    hasMore: rows.length > params.pageSize,
  };
}

// Last page that holds rows for `total` matching rows; 1 when there are none.
// A list whose page past the first comes back empty redirects here.
export function lastPageFor(total: number, pageSize: number): number {
  return Math.min(MAX_PAGE, Math.max(1, Math.ceil(total / pageSize)));
}

// Builds a same-page prev/next href that keeps every other query param. `page`
// and `pageSize` are rewritten to canonical values; other filters survive,
// arrays are reduced to a single value and empty values are dropped. `filters`
// overrides individual filters (undefined or "" removes them), so the same
// helper builds the links for search, tabs and prev/next.
export function paginationHref(
  basePath: string,
  searchParams: SearchParamsRecord,
  page: number,
  filters?: Record<string, string | undefined>,
): string {
  const normalized = parsePaginationParams(searchParams);
  const query = new URLSearchParams();

  for (const [key, value] of Object.entries(searchParams)) {
    if (key === "page" || key === "pageSize") continue;
    const scalar = searchParamValue(value);
    if (scalar !== undefined && scalar !== "") query.set(key, scalar);
  }

  for (const [key, value] of Object.entries(filters ?? {})) {
    if (value === undefined || value === "") query.delete(key);
    else query.set(key, value);
  }

  query.set("page", String(Math.max(1, Math.trunc(page))));
  query.set("pageSize", String(normalized.pageSize));

  return `${basePath}?${query.toString()}`;
}

// Changing a filter starts again at page 1: the old offset may be out of range
// for the new result set. `pageSize` and unrelated params are kept.
export function filterHref(
  basePath: string,
  searchParams: SearchParamsRecord,
  filters: Record<string, string | undefined>,
): string {
  return paginationHref(basePath, searchParams, 1, filters);
}
