import Link from "next/link";

import { DiscardDraftButton } from "@/components/tenders/discard-draft-button";
import { formatDateTime } from "@/components/tenders/format";
import { PhaseBadge, roundLabel } from "@/components/tenders/phase-badge";
import { Card, PageShell } from "@/components/ui/page-shell";
import { requireUser } from "@/lib/auth/require-user";
import { TenderNotices } from "@/components/tenders/notices";
import { listTenderDraftsService } from "@/lib/services/tender-drafts";
import { listTenderNoticesService, listTendersService } from "@/lib/services/tenders";

const primaryLink =
  "inline-flex min-h-11 items-center justify-center rounded-[14px] bg-action-primary px-5 py-2 text-sm font-semibold text-on-action-primary hover:bg-action-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

const tenderLink = "text-base font-semibold text-brand-green-700 underline";

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

// The emprendedor's tenders, newest first. Each draft has its own link so the
// emprendedor chooses which one to continue (N-31). Data filtered by session.
export default async function TendersPage() {
  const user = await requireUser();
  const [tenders, notices, drafts] = await Promise.all([
    listTendersService(user.id),
    listTenderNoticesService(user.id),
    listTenderDraftsService(user.id),
  ]);

  return (
    <PageShell
      eyebrow="Compras de insumos"
      title="Licitaciones"
      description="Publicá una compra y los proveedores registrados compiten por rondas, sin conocerse entre sí. Vos decidís a quién le comprás."
      actions={
        // Always open: a draft can be prepared while another tender runs.
        <Link href="/licitaciones/nueva" className={primaryLink}>
          Nueva licitación
        </Link>
      }
    >
      <TenderNotices notices={notices} />

      {drafts.length > 0 && (
        <section className="space-y-3" aria-labelledby="borradores">
          <h2 id="borradores" className="text-lg font-bold text-fg">
            Borradores
          </h2>
          <Card>
            <ul className="divide-y divide-border-default">
              {drafts.map((draft) => (
                <li
                  key={draft.id}
                  className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center rounded-full bg-warning-subtle px-3 py-1 text-xs font-semibold text-warning">
                        Borrador N° {draft.number}
                      </span>
                      <span className="text-sm text-fg-muted tabular-nums">
                        Guardado el {formatDateTime(draft.updatedAt)}
                      </span>
                    </div>
                    <p className="text-sm text-fg-muted">
                      {plural(draft.itemCount, "insumo cargado", "insumos cargados")} · Retomalo donde lo dejaste.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/licitaciones/nueva?borrador=${draft.id}`}
                      aria-label={`Continuar borrador N° ${draft.number}`}
                      className={primaryLink}
                    >
                      Continuar
                    </Link>
                    <DiscardDraftButton draftId={draft.id} number={draft.number} />
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}

      <Card title="Tus licitaciones">
        {tenders.length === 0 ? (
          <p className="text-sm text-fg-muted">Todavía no publicaste licitaciones.</p>
        ) : (
          <ul className="divide-y divide-border-default">
            {tenders.map((tender) => (
              <li key={tender.id} className="py-4 first:pt-0 last:pb-0">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <Link href={`/licitaciones/${tender.id}`} className={tenderLink}>
                      Licitación N° {tender.number}
                    </Link>
                    <p className="text-sm text-fg-muted">
                      {plural(tender.itemCount, "insumo", "insumos")} ·{" "}
                      {plural(tender.supplierCount, "proveedor ofertó", "proveedores ofertaron")}
                    </p>
                    <p className="text-sm text-fg-muted tabular-nums">
                      Del {formatDateTime(tender.startsAt)} al {formatDateTime(tender.endsAt)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-sm text-fg-muted">
                    <PhaseBadge phase={tender.phase} />
                    {roundLabel(tender.currentRound, tender.roundCount) && (
                      <span className="inline-flex items-center rounded-full bg-surface-tint px-3 py-1 text-xs font-semibold text-fg">
                        {roundLabel(tender.currentRound, tender.roundCount)}
                      </span>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </PageShell>
  );
}
