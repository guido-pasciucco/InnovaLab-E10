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

// Next.js hands `searchParams` as `Promise<Record<string, string | string[] | undefined>>`.
export type SearchParamsRecord = Record<string, string | string[] | undefined>;

// Structured input accepted by services. The server re-validates here: a URL
// parser is not the only door into a service (tests and future callers pass
// values directly), and `pageSize` must never reach the query unbounded.
export const paginationSchema = z.object({
  page: z.number().int().min(1),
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
  // Optional: only when the UI needs a total. Requires a separate count(*).
  total?: number;
  totalPages?: number;
};

// A repeated key (`?page=1&page=2`) is ambiguous: drop it and fall back to the
// default. A single value is used as-is, even when it looks like an array.
function firstString(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value.length === 1 ? value[0] : undefined;
  return value;
}

// Untrusted URL values are normalized, not thrown: an odd URL must not break
// the page. Invalid, missing, negative, fractional and out-of-range values all
// fall back to the defaults, so `pageSize` is always between 1 and 100.
export const paginationSearchParamsSchema = z.object({
  page: z.coerce.number().int().min(1).catch(DEFAULT_PAGE),
  pageSize: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).catch(DEFAULT_PAGE_SIZE),
});

export function parsePaginationParams(searchParams: SearchParamsRecord): Pagination {
  const { page, pageSize } = paginationSearchParamsSchema.parse({
    page: firstString(searchParams.page),
    pageSize: firstString(searchParams.pageSize),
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

// Builds a same-page prev/next href that keeps every other query param. `page`
// and `pageSize` are rewritten to canonical values; other filters survive,
// arrays are reduced to a single value and empty values are dropped.
export function paginationHref(
  basePath: string,
  searchParams: SearchParamsRecord,
  page: number,
): string {
  const normalized = parsePaginationParams(searchParams);
  const query = new URLSearchParams();

  for (const [key, value] of Object.entries(searchParams)) {
    if (key === "page" || key === "pageSize") continue;
    const scalar = firstString(value);
    if (scalar !== undefined && scalar !== "") query.set(key, scalar);
  }

  query.set("page", String(Math.max(1, Math.trunc(page))));
  query.set("pageSize", String(normalized.pageSize));

  return `${basePath}?${query.toString()}`;
}
