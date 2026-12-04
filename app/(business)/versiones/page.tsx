import Link from "next/link";

import { Card, PageShell } from "@/components/ui/page-shell";
import { GenerateVersionButton } from "@/components/versions/generate-version-button";
import { requireUser } from "@/lib/auth/require-user";
import { getUserDefaultBusiness } from "@/lib/services/supplies";
import { listVersionsService } from "@/lib/services/versions";

export default async function VersionsPage() {
  const user = await requireUser();
  const business = await getUserDefaultBusiness(user.id);
  const versions = business ? await listVersionsService(user.id, business.id) : [];

  return (
    <PageShell
      eyebrow={business?.name ?? "Numora"}
      title="Versiones"
      description="Cada versión guarda el estado de tu negocio en un punto del historial. Solo incluye lo que cargaste o modificaste desde que empezó el historial de cambios. Los resultados se calculan al consultarla."
      actions={<GenerateVersionButton />}
    >
      <Card title="Versiones guardadas">
        {versions.length === 0 ? (
          <p className="text-sm text-fg-muted">Todavía no guardaste ninguna versión.</p>
        ) : (
          <ul className="divide-y divide-border-default">
            {versions.map((version) => (
              <li key={version.id} className="flex items-center justify-between gap-4 py-3">
                <div>
                  <Link
                    href={`/versiones/${version.id}`}
                    className="font-semibold text-brand-green-700 hover:underline"
                  >
                    Versión {version.number}
                  </Link>
                  <p className="text-sm text-fg-muted">
                    {new Date(version.createdAt).toLocaleString("es-AR")}
                  </p>
                </div>
                <span className="text-xs text-fg-muted">Punto {version.markerSequence}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </PageShell>
  );
}
