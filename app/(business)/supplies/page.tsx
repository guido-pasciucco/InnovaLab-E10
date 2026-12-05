import { requireUser } from "@/lib/auth/require-user";
import { PaginationControls } from "@/components/ui/pagination-controls";
import { SuppliesCatalog } from "@/components/supplies/supplies-catalog";
import { parsePaginationParams } from "@/lib/pagination";
import type { SupplyItem } from "@/lib/schemas/supplies/supplies";
import { listSuppliesService } from "@/lib/services/supplies";

// Protected page: session validated server-side, data filtered by user id.
// Reference implementation of the list-view pagination pattern: the URL owns
// `page`/`pageSize` and only the current page reaches the client catalog.
type SuppliesPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function SuppliesPage({ searchParams }: SuppliesPageProps) {
  const user = await requireUser();
  const params = await searchParams;
  const pagination = parsePaginationParams(params);
  const result = await listSuppliesService(user.id, pagination);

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
      <div className="mx-auto w-full max-w-6xl space-y-5">
        <header>
          <p className="text-xs font-semibold tracking-[0.12em] text-brand-green-700 uppercase">Catálogo</p>
          <h1 className="mt-1 text-[1.625rem] font-bold tracking-[-0.025em] text-fg sm:text-[1.75rem]">Insumos y packaging</h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-fg-muted sm:text-base">
            Anotá cada insumo y packaging con el precio, la cantidad y la unidad de medida.
          </p>
        </header>

        <SuppliesCatalog supplies={supplies} />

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
