import Link from "next/link";
import { notFound } from "next/navigation";

import { Card, PageShell } from "@/components/ui/page-shell";
import { requireUser } from "@/lib/auth/require-user";
import { formatARS } from "@/lib/money/format";
import { getUserDefaultBusiness } from "@/lib/services/supplies";
import { deriveVersionResults } from "@/lib/services/version-results";
import { getVersionService } from "@/lib/services/versions";

function display(value: unknown) {
  return value === null || value === undefined || value === "" ? "—" : String(value);
}

function FieldList({ fields }: { fields: Record<string, unknown> }) {
  return (
    <dl className="grid gap-2 text-sm sm:grid-cols-2">
      {Object.entries(fields).map(([field, value]) => (
        <div key={field} className="flex justify-between gap-3 border-b border-border-default py-1">
          <dt className="text-fg-muted">{field}</dt>
          <dd className="text-right font-semibold text-fg">{display(value)}</dd>
        </div>
      ))}
    </dl>
  );
}

export default async function VersionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const business = await getUserDefaultBusiness(user.id);
  if (!business) notFound();

  const detail = await getVersionService(user.id, business.id, id);
  if (!detail) notFound();

  const { version, state } = detail;
  const results = deriveVersionResults(state);

  return (
    <PageShell
      eyebrow={business.name}
      title={`Versión ${version.number}`}
      description={`Estado reconstruido hasta el punto ${version.markerSequence} del historial. Los resultados se calculan con la lógica vigente, no se guardaron con la versión.`}
      links={[{ href: "/versiones", label: "Volver a versiones" }]}
    >
      <Card title="Datos del negocio">
        {state.business ? (
          <FieldList fields={state.business} />
        ) : (
          <p className="text-sm text-fg-muted">Sin datos cargados en este punto.</p>
        )}
      </Card>

      <Card title="Resultados calculados">
        {results.length === 0 ? (
          <p className="text-sm text-fg-muted">Sin productos para calcular.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {results.map((result) => (
              <li key={result.productId} className="rounded-xl bg-surface-tint p-3">
                <p className="font-semibold">{result.name}</p>
                <p>
                  Costo unitario: {result.unitCost ? formatARS(result.unitCost) : "—"} · Precio
                  sugerido: {result.suggestedPrice ? formatARS(result.suggestedPrice) : "—"}
                </p>
                {result.unavailableCode && (
                  <p className="text-xs text-fg-muted">Sin resultado: {result.unavailableCode}</p>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-fg-muted">
          Los resultados se calculan con la lógica vigente al consultar; pueden diferir de los que
          viste al guardar.
        </p>
      </Card>

      <Card title="Insumos">
        {state.supplies.length === 0 ? (
          <p className="text-sm text-fg-muted">Sin insumos.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {state.supplies.map((supply) => (
              <li key={supply.id} className="rounded-xl bg-surface-tint p-3">
                <p className="font-semibold">{display(supply.fields.name)}</p>
                <FieldList fields={supply.fields} />
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Productos y recetas">
        {state.products.length === 0 ? (
          <p className="text-sm text-fg-muted">Sin productos.</p>
        ) : (
          <ul className="space-y-3 text-sm">
            {state.products.map((product) => (
              <li key={product.id} className="rounded-xl bg-surface-tint p-3">
                <p className="font-semibold">{display(product.fields.name)}</p>
                <FieldList fields={product.fields} />
                <ul className="mt-2 space-y-1 pl-3 text-fg-muted">
                  {state.recipe
                    .filter((line) => line.productId === product.id)
                    .map((line) => (
                      <li key={`${line.productId}:${line.supplyId}`}>
                        {display(line.quantity)} {display(line.unit)} · {display(line.supplyId)}
                      </li>
                    ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Presentaciones y packaging">
        {state.presentations.length === 0 ? (
          <p className="text-sm text-fg-muted">Sin presentaciones.</p>
        ) : (
          <ul className="space-y-3 text-sm">
            {state.presentations.map((presentation) => (
              <li key={presentation.id} className="rounded-xl bg-surface-tint p-3">
                <p className="font-semibold">{display(presentation.fields.name)}</p>
                <FieldList fields={presentation.fields} />
                <ul className="mt-2 space-y-1 pl-3 text-fg-muted">
                  {state.packaging
                    .filter((line) => line.presentationId === presentation.id)
                    .map((line) => (
                      <li key={`${line.presentationId}:${line.supplyId}`}>
                        {display(line.quantity)} {display(line.unit)} · {display(line.supplyId)}
                      </li>
                    ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Gastos del período">
        {state.periodCostLines.length === 0 ? (
          <p className="text-sm text-fg-muted">Sin gastos.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {state.periodCostLines.map((line) => (
              <li key={line.id} className="rounded-xl bg-surface-tint p-3">
                <FieldList fields={line.fields} />
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Link href="/versiones" className="text-sm font-semibold text-brand-green-700 hover:underline">
        Volver a versiones
      </Link>
    </PageShell>
  );
}
