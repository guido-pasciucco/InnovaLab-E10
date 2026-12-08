import Link from "next/link";
import { notFound } from "next/navigation";

import { requireUser } from "@/lib/auth/require-user";
import { toRecipeSupplyOptions } from "@/lib/schemas/products/products";
import { getProductService } from "@/lib/services/products";
import { listSuppliesService } from "@/lib/services/supplies";
import { IngredientsManager } from "@/components/products/ingredients-manager";

export default async function ProductIngredientsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireUser();
  const [product, supplies] = await Promise.all([
    getProductService(user.id, id),
    listSuppliesService(user.id),
  ]);

  if (!product) notFound();

  return (
    <main id="main-content" tabIndex={-1} className="px-4 py-10 sm:px-6">
      <div className="mx-auto w-full max-w-5xl space-y-8">
        <header>
          <Link
            href="/products"
            className="text-sm font-semibold text-link underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            ← Volver a productos
          </Link>
          <h1 className="mt-2 text-3xl font-bold text-fg sm:text-4xl">
            Ingredientes de {product.name}
          </h1>
          <p className="mt-2 max-w-xl text-base text-fg-muted">
            Cargá cada ingrediente por separado. Con la receta y el rendimiento
            se calcula el costo variable del producto.
          </p>
        </header>

        <IngredientsManager product={product} supplies={toRecipeSupplyOptions(supplies)} />
      </div>
    </main>
  );
}
