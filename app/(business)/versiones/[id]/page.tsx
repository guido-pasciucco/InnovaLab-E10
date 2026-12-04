import { notFound } from "next/navigation";

import { PageShell } from "@/components/ui/page-shell";
import { VersionStateView } from "@/components/versions/version-state";
import { requireUser } from "@/lib/auth/require-user";
import { getUserDefaultBusiness } from "@/lib/services/supplies";
import { deriveVersionResults } from "@/lib/services/version-results";
import { getVersionService } from "@/lib/services/versions";

export default async function VersionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireUser();
  const business = await getUserDefaultBusiness(user.id);
  if (!business) notFound();

  const detail = await getVersionService(user.id, business.id, id);
  if (!detail) notFound();

  const { version, state } = detail;
  const results = deriveVersionResults(state);
  const createdAt = new Date(version.createdAt).toLocaleString("es-AR");

  return (
    <PageShell
      eyebrow={business.name}
      title={`Versión ${version.number}`}
      description={
        <>
          Guardada el {createdAt}. Es una copia de solo lectura de lo que
          cargaste o modificaste desde que empezó el historial de cambios; los
          datos anteriores a ese momento no aparecen. Los resultados se
          calculan con la lógica vigente al consultar.
        </>
      }
      links={[{ href: "/versiones", label: "Volver a versiones" }]}
    >
      <VersionStateView state={state} results={results} />
    </PageShell>
  );
}
