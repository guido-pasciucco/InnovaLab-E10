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
          <div className="rounded-2xl border border-border-default bg-surface-tint px-4 py-8 text-center">
            <p className="text-sm text-fg-muted">Todavía no guardaste ninguna versión.</p>
          </div>
        ) : (
          <ul className="divide-y divide-border-default">
            {versions.map((version) => (
              <li key={version.id} className="flex items-center justify-between gap-4 py-3 transition-colors hover:bg-surface-tint/70">
                <div>
                  <Link
                    href={`/versiones/${version.id}`}
                    className="rounded-md font-semibold text-brand-green-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    Versión {version.number}
                  </Link>
                  <p className="tabular-nums text-sm text-fg-muted">
                    {new Date(version.createdAt).toLocaleString("es-AR")}
                  </p>
                </div>
                <span className="shrink-0 rounded-full border border-border-default bg-surface-tint px-2.5 py-1 text-xs font-semibold tabular-nums text-fg-muted">
                  Punto {version.markerSequence}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </PageShell>
  );
}
