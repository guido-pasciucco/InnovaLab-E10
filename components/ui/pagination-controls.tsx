import Link from "next/link";

import { buttonClassName } from "@/components/ui/button";
import { paginationHref, type SearchParamsRecord } from "@/lib/pagination";

// Server component: prev/next are real links, so the URL stays the source of
// truth and back/forward work without client state. Every filter already in
// the query string is preserved by `paginationHref`.

type PaginationControlsProps = {
  basePath: string;
  searchParams: SearchParamsRecord;
  page: number;
  hasMore: boolean;
};

const LINK_CLASS = buttonClassName({
  variant: "outline",
  size: "sm",
  className: "min-h-10! rounded-[10px]! px-4! text-sm! font-semibold!",
});
const DISABLED_CLASS = `${LINK_CLASS} pointer-events-none! opacity-50!`;

export function PaginationControls({
  basePath,
  searchParams,
  page,
  hasMore,
}: PaginationControlsProps) {
  // A single page with no next page needs no controls.
  if (page === 1 && !hasMore) return null;

  return (
    <nav
      aria-label="Paginación"
      className="flex items-center justify-between gap-3 rounded-2xl border border-border-default bg-surface px-4 py-3 shadow-sm"
    >
      {page > 1 ? (
        <Link href={paginationHref(basePath, searchParams, page - 1)} className={LINK_CLASS}>
          Anterior
        </Link>
      ) : (
        <span className={DISABLED_CLASS} aria-disabled="true">
          Anterior
        </span>
      )}

      <span
        className="rounded-xl bg-surface-tint px-3 py-1.5 text-sm font-semibold tabular-nums text-fg-muted"
        aria-live="polite"
      >
        Página {page}
      </span>

      {hasMore ? (
        <Link href={paginationHref(basePath, searchParams, page + 1)} className={LINK_CLASS}>
          Siguiente
        </Link>
      ) : (
        <span className={DISABLED_CLASS} aria-disabled="true">
          Siguiente
        </span>
      )}
    </nav>
  );
}
