import "server-only";

import { and, count, eq, inArray, or, sql, type AnyColumn, type SQL } from "drizzle-orm";

import { supplies } from "@/lib/db/supplies/table";
import { getDrizzleClient, type Db } from "@/lib/db/client";
import type { SupplyRow } from "@/lib/db/supplies/validation";
import {
  paginationSchema,
  toPaginated,
  type Paginated,
  type PaginationParams,
} from "@/lib/pagination";
import {
  ACCENT_FOLD_FROM,
  ACCENT_FOLD_TO,
  escapeLikePattern,
  normalizeSearch,
} from "@/lib/search";
import { supplyKindField, type SupplyKind } from "@/lib/schemas/supplies/fields";
import { supplyUnitsMatchingMinimumUnit } from "@/lib/schemas/supplies/units";
import type { VerifiedUserId } from "./auth";
import { suppliesOwnedBy } from "./supply-ownership";

// Read side of the supply catalog: the paginated list view, its counters and
// the full catalog for screens that are not a list. Owner-scoped through
// `suppliesOwnedBy`; the service throws (ZodError) and the doors translate.

// The page reads `kind` and `q` from the URL leniently (an odd value falls back
// to the default) and passes clean values. The service validates them strictly,
// like `paginationSchema`, because a URL parser is not its only caller.
export type SupplyListFilters = {
  kind?: SupplyKind;
  q?: string;
};
export type SupplyListParams = PaginationParams & SupplyListFilters;

const supplyListKind = supplyKindField.default("supply");

// Accent- and case-insensitive substring match. `normalizeSearch` folds the
// term with the same map the SQL folds the column with.
function matchesSearch(column: AnyColumn, term: string): SQL {
  const pattern = `%${escapeLikePattern(term)}%`;
  return sql`lower(translate(${column}, ${ACCENT_FOLD_FROM}, ${ACCENT_FOLD_TO})) like ${pattern} escape '\\'`;
}

// One filter definition for both the page query and its count: owner, tab and
// search (name, purchase unit and the minimum unit derived from the catalog).
// Search and tab are applied BEFORE the limit, so they see the whole catalog.
function supplyListConditions(userId: VerifiedUserId, filters: SupplyListFilters): SQL[] {
  const kind = supplyListKind.parse(filters.kind);
  const term = normalizeSearch(filters.q ?? "");
  const conditions: SQL[] = [suppliesOwnedBy(userId), eq(supplies.kind, kind)];

  if (term) {
    const search: SQL[] = [
      matchesSearch(supplies.name, term),
      matchesSearch(supplies.purchaseUnit, term),
    ];
    // L → ml, cm → mm, docena → unidad, etc. The catalog is the source of truth
    // both here and in the table's "Unidad mínima" column.
    const derived = supplyUnitsMatchingMinimumUnit(term);
    if (derived.length > 0) search.push(inArray(supplies.purchaseUnit, derived));

    const match = or(...search);
    if (match) conditions.push(match);
  }

  return conditions;
}

export async function listSuppliesService(
  userId: VerifiedUserId,
  params: SupplyListParams,
  db: Db = getDrizzleClient(),
): Promise<Paginated<SupplyRow>> {
  // Re-validate at the service boundary: the page normalizes the URL, but a
  // service can also be called directly and the offset must stay bounded.
  const { page, pageSize } = paginationSchema.parse(params);

  const rows = await db
    .select()
    .from(supplies)
    .where(and(...supplyListConditions(userId, params)))
    .orderBy(supplies.createdAt, supplies.id)
    .limit(pageSize + 1)
    .offset((page - 1) * pageSize);
  // Owner filter and deterministic order: no row from another user can enter a
  // page, and pages do not overlap on equal timestamps.
  return toPaginated(rows, { page, pageSize });
}

// Rows matching the list filters. The page calls it only when a page past the
// first comes back empty, to find the last page that still has rows.
export async function countSuppliesService(
  userId: VerifiedUserId,
  filters: SupplyListFilters,
  db: Db = getDrizzleClient(),
): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(supplies)
    .where(and(...supplyListConditions(userId, filters)));

  return Number(row?.total ?? 0);
}

// Full-catalog counters for the tabs. They ignore `q` on purpose: the labels
// say how many items the user owns of each kind, not how many match a search.
export async function countSuppliesByKindService(
  userId: VerifiedUserId,
  db: Db = getDrizzleClient(),
): Promise<Record<SupplyKind, number>> {
  const rows = await db
    .select({ kind: supplies.kind, total: count() })
    .from(supplies)
    .where(suppliesOwnedBy(userId))
    .groupBy(supplies.kind);

  const totals: Record<SupplyKind, number> = { supply: 0, packaging: 0 };
  for (const row of rows) totals[row.kind] = Number(row.total);
  return totals;
}

// For non-list-view consumers (home summary, recipe and packaging selectors)
// that need the whole catalog. Owner-scoped and ordered like the paginated
// reader, but explicitly NOT a list view: do not use it to render a catalog.
export async function listAllSuppliesService(
  userId: VerifiedUserId,
  db: Db = getDrizzleClient(),
): Promise<SupplyRow[]> {
  return db
    .select()
    .from(supplies)
    .where(suppliesOwnedBy(userId))
    .orderBy(supplies.createdAt, supplies.id);
}
