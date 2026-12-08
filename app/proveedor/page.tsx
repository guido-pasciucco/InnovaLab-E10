import Link from "next/link";

import LogoutButton from "@/components/auth/logout-button";
import { formatDateTime } from "@/components/tenders/format";
import { PhaseBadge, roundLabel } from "@/components/tenders/phase-badge";
import { Card, PageShell } from "@/components/ui/page-shell";
import { requireSupplier } from "@/lib/auth/require-supplier";
import { formatCuit } from "@/lib/schemas/suppliers/cuit";
import { listSupplierEmprendedoresService } from "@/lib/services/suppliers";
import { SupplierNotices } from "@/components/tenders/notices";
import {
  listSupplierNoticesService,
  listSupplierTendersService,
  type SupplierTenderSummary,
} from "@/lib/services/tenders";

// Supplier panel ("dashboard unificado", annex 03): the tenders of every
// emprendedor the supplier is linked to, grouped by emprendedor (RN-22). It
// never opens the emprendedor's calculator or catalog (RN-07).
export default async function SupplierPanelPage() {
  const { user, supplier } = await requireSupplier();
  const [emprendedores, tenders, notices] = await Promise.all([
    listSupplierEmprendedoresService(user.id),
    listSupplierTendersService(user.id),
    listSupplierNoticesService(user.id),
  ]);

  const tendersByOwner = new Map<string, SupplierTenderSummary[]>();
  for (const tender of tenders) {
    tendersByOwner.set(tender.ownerUserId, [...(tendersByOwner.get(tender.ownerUserId) ?? []), tender]);
  }

  return (
    <PageShell
      eyebrow={`${supplier.businessName} · CUIT ${formatCuit(supplier.cuit)}`}
      title="Panel de proveedor"
      description="Acá ves las licitaciones de los emprendedores que te invitaron y todos sus avisos."
      actions={<LogoutButton />}
    >
      <SupplierNotices notices={notices} />
      {emprendedores.length === 0 && (
        <Card>
          <div className="rounded-2xl border border-border-default bg-surface-tint px-4 py-8 text-center">
            <p className="text-sm text-fg-muted">Todavía no estás vinculado con ningún emprendedor.</p>
            <p className="mt-1 text-xs text-fg-muted">
              Cuando alguien te invite, sus licitaciones van a aparecer acá.
            </p>
          </div>
        </Card>
      )}
      {emprendedores.map((emprendedor) => {
        const own = tendersByOwner.get(emprendedor.ownerUserId) ?? [];
        return (
          <Card key={emprendedor.ownerUserId} title={emprendedor.ownerName} id={`emp-${emprendedor.ownerUserId}`}>
            {own.length === 0 ? (
              <p className="rounded-xl border border-border-default bg-surface-tint px-3.5 py-2.5 text-sm text-fg-muted">
                Todavía no te invitó a ninguna licitación.
              </p>
            ) : (
              <ul className="divide-y divide-border-default">
                {own.map((tender) => (
                  <li key={tender.id} className="flex flex-col gap-2 py-3 transition-colors hover:bg-surface-tint/70 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <Link
                        href={`/proveedor/licitaciones/${tender.id}`}
                        className="rounded-md text-base font-semibold text-brand-green-700 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                      >
                        Licitación N° {tender.number}
                      </Link>
                      <p className="text-sm tabular-nums text-fg-muted">
                        Del {formatDateTime(tender.startsAt)} al {formatDateTime(tender.endsAt)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-sm text-fg-muted">
                      {roundLabel(tender.currentRound, tender.roundCount)}
                      <PhaseBadge phase={tender.phase} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        );
      })}
    </PageShell>
  );
}
