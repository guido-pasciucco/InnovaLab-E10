import { redirect } from "next/navigation";

import { requireUser } from "@/lib/auth/require-user";
import { PaginationControls } from "@/components/ui/pagination-controls";
import { SuppliesCatalog } from "@/components/supplies/supplies-catalog";
import {
  lastPageFor,
  paginationHref,
  parsePaginationParams,
  searchParamValue,
  type SearchParamsRecord,
} from "@/lib/pagination";
import { MAX_SEARCH_LENGTH } from "@/lib/search";
import { supplyKindField } from "@/lib/schemas/supplies/fields";
import type { SupplyItem } from "@/lib/schemas/supplies/supplies";
import {
  countSuppliesByKindService,
  countSuppliesService,
  listSuppliesService,
} from "@/lib/services/supply-list";

// Protected page: session validated server-side, data filtered by user id.
// Reference implementation of the list-view pagination pattern: the URL owns
// `page`, `pageSize`, `kind` and `q`; only the current, filtered page reaches
// the client catalog.
type SuppliesPageProps = {
  searchParams: Promise<SearchParamsRecord>;
};

export default async function SuppliesPage({ searchParams }: SuppliesPageProps) {
  const user = await requireUser();
  const params = await searchParams;
  const pagination = parsePaginationParams(params);
  // Lenient URL reading: an unknown tab falls back to Insumos and an overlong
  // search is cut. The service validates the clean values again.
  const kind = supplyKindField.catch("supply").parse(searchParamValue(params.kind));
  const q = (searchParamValue(params.q) ?? "").slice(0, MAX_SEARCH_LENGTH);

  const [result, counts] = await Promise.all([
    listSuppliesService(user.id, {
      page: pagination.page,
      pageSize: pagination.pageSize,
      kind,
      q,
    }),
    countSuppliesByKindService(user.id),
  ]);

  // A page past the first that comes back empty points beyond the filtered
  // catalog: its last row was deleted, or the URL was edited. Only then count
  // the matches and redirect to the last page with rows, instead of rendering
  // the "no supplies yet" message. The target is always lower than the current
  // page, so a delete that races this count cannot cause a redirect loop.
  // `paginationHref` keeps the tab, the search and the page size.
  if (result.items.length === 0 && pagination.page > 1) {
    const total = await countSuppliesService(user.id, { kind, q });
    const target = Math.min(lastPageFor(total, pagination.pageSize), pagination.page - 1);
    redirect(paginationHref("/supplies", params, target));
  }

  // Only the fields the client needs cross the RSC boundary: no owner id or
  // timestamps, and no rows outside the requested page.
  const supplies: SupplyItem[] = result.items.map((row) => ({
    id: row.id,
    kind: row.kind,
    name: row.name,
    purchasePrice: row.purchasePrice,
    purchaseQuantity: row.purchaseQuantity,
    purchaseUnit: row.purchaseUnit,
  }));

  return (
    <main className="min-w-0 px-4 py-6 sm:px-6 sm:py-7">
      <div className="mx-auto w-full max-w-6xl space-y-4">
        <header>
          <p className="text-sm font-semibold tracking-wide text-brand-green-700 uppercase">Catálogo</p>
          <h1 className="mt-1 text-[1.625rem] font-bold tracking-[-0.025em] text-balance text-fg sm:text-[1.75rem]">
            Insumos y packaging
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-balance text-fg-muted sm:text-base">
            Anotá cada insumo y packaging con el precio, la cantidad y la unidad de medida.
          </p>
        </header>

        <SuppliesCatalog
          supplies={supplies}
          counts={counts}
          kind={kind}
          q={q}
          page={result.page}
          searchParams={params}
          basePath="/supplies"
        />

        <PaginationControls
          basePath="/supplies"
          searchParams={params}
          page={result.page}
          hasMore={result.hasMore}
        />
      </div>
    </main>
  );
}
