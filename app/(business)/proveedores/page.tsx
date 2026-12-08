import { InviteLinkForm } from "@/components/suppliers/invite-link-form";
import { formatDateTime } from "@/components/tenders/format";
import { Card, PageShell } from "@/components/ui/page-shell";
import { requireUser } from "@/lib/auth/require-user";
import { formatCuit } from "@/lib/schemas/suppliers/cuit";
import {
  listLinkedSuppliersService,
  listSupplierInvitesService,
  type SupplierInviteStatus,
} from "@/lib/services/suppliers";

const STATUS_LABEL: Record<SupplierInviteStatus, string> = {
  pending: "Sin usar",
  used: "Usado",
  expired: "Vencido",
};

const STATUS_CLASS: Record<SupplierInviteStatus, string> = {
  pending: "border-warning/30 bg-warning-subtle text-warning",
  used: "border-success/20 bg-success-subtle text-success",
  expired: "border-border-default bg-surface-tint text-fg-muted",
};

// The emprendedor's suppliers (RN-05, RN-22, RN-23): the ones linked to them
// and the personal links they generated. Data filtered by the session user.
export default async function SuppliersPage() {
  const user = await requireUser();
  const [suppliers, invites] = await Promise.all([
    listLinkedSuppliersService(user.id),
    listSupplierInvitesService(user.id),
  ]);

  return (
    <PageShell
      eyebrow="Licitaciones"
      title="Proveedores"
      description="Invitá a tus proveedores con un enlace personal. Solo los proveedores registrados con vos pueden participar en tus licitaciones."
    >
      <Card title="Invitar a un proveedor" id="invitar">
        <p className="text-sm text-fg-muted">
          Generá un enlace por proveedor y mandáselo por WhatsApp, mail o el medio que prefieras. Sirve una sola vez
          y vence a los 7 días. Si ya tiene cuenta de proveedor, entra con ella y queda vinculado con vos.
        </p>
        <InviteLinkForm />
      </Card>

      <Card title={`Tus proveedores (${suppliers.length})`} id="proveedores">
        {suppliers.length === 0 ? (
          <div className="rounded-2xl border border-border-default bg-surface-tint px-4 py-8 text-center">
            <p className="text-sm text-fg-muted">Todavía no tenés proveedores registrados.</p>
            <p className="mt-1 text-xs text-fg-muted">
              Generá un enlace de invitación y compartilo con tu proveedor.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-border-default">
            {suppliers.map((supplier) => (
              <li key={supplier.userId} className="py-3 text-sm transition-colors hover:bg-surface-tint/70">
                <p className="font-semibold text-fg">{supplier.businessName}</p>
                <p className="text-fg-muted">
                  CUIT {formatCuit(supplier.cuit)} · {supplier.contactName} · {supplier.phone} · {supplier.email}
                </p>
                <p className="text-fg-muted">Rubros: {supplier.categories.join(", ")}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Enlaces generados" id="enlaces">
        {invites.length === 0 ? (
          <div className="rounded-2xl border border-border-default bg-surface-tint px-4 py-8 text-center">
            <p className="text-sm text-fg-muted">Todavía no generaste enlaces.</p>
            <p className="mt-1 text-xs text-fg-muted">El primero aparece acá apenas lo crees.</p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-border-default">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-border-default bg-surface-tint text-xs font-semibold tracking-wide text-fg-muted uppercase">
                  <th scope="col" className="px-3 py-2.5">Para</th>
                  <th scope="col" className="px-3 py-2.5 whitespace-nowrap">Generado</th>
                  <th scope="col" className="px-3 py-2.5 whitespace-nowrap">Vence</th>
                  <th scope="col" className="px-3 py-2.5">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-default">
                {invites.map((invite) => (
                  <tr key={invite.id} className="transition-colors hover:bg-surface-tint/70">
                    <td className="px-3 py-3 text-fg">{invite.label}</td>
                    <td className="px-3 py-3 whitespace-nowrap tabular-nums text-fg-muted">{formatDateTime(invite.createdAt)}</td>
                    <td className="px-3 py-3 whitespace-nowrap tabular-nums text-fg-muted">{formatDateTime(invite.expiresAt)}</td>
                    <td className="px-3 py-3 text-fg">
                      <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${STATUS_CLASS[invite.status]}`}>
                        {STATUS_LABEL[invite.status]}
                      </span>
                      {invite.supplierBusinessName && (
                        <span className="ml-2 text-xs text-fg-muted">por {invite.supplierBusinessName}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </PageShell>
  );
}
