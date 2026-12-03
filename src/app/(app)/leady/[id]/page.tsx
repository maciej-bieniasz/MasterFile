import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import { ActionForm } from "@/components/action-form";
import { AuditTrail } from "@/components/audit-trail";
import { Card, PageHeader } from "@/components/ui";
import { requirePermission } from "@/server/auth/dal";
import { can } from "@/server/auth/policy";
import { dictionaryOptions } from "@/server/common";
import { getLead } from "@/server/services";
import { convertLeadAction, saveLeadAction } from "../../serwis/actions";
import { LeadFields } from "../lead-fields";

export default async function LeadPage({ params }: PageProps<"/leady/[id]">) {
  const user = await requirePermission("clients.read");
  const { id } = await params;
  const { db } = await getDb();
  const l = await getLead(db, id);
  if (!l) notFound();
  const channels = await dictionaryOptions(db, "lead_channel");
  const write = can(user.role, "clients.write");
  return (
    <>
      <PageHeader title={l.name} back={{ href: "/leady", label: "Leady" }} />
      <div className="grid gap-4 xl:grid-cols-[3fr_2fr]">
        <Card>
          <ActionForm action={saveLeadAction.bind(null, l.id)} hideSubmit={!write}>
            <LeadFields l={l} channels={channels} />
          </ActionForm>
        </Card>
        <div className="space-y-4">
          <Card title="Konwersja">
            {l.clientId ? (
              <p className="text-sm">
                Klient: <Link className="underline" href={`/klienci/${l.clientId}`}>karta klienta</Link> ·{" "}
                <Link className="underline" href={`/zlecenia/nowe?klient=${l.clientId}`}>nowe zlecenie</Link>
              </p>
            ) : write ? (
              <div className="space-y-2">
                <ActionForm action={convertLeadAction.bind(null, l.id)} submitLabel="Utwórz klienta">
                  <input type="hidden" name="then" value="client" />
                </ActionForm>
                <ActionForm action={convertLeadAction.bind(null, l.id)} submitLabel="Utwórz klienta i zlecenie">
                  <input type="hidden" name="then" value="order" />
                </ActionForm>
              </div>
            ) : (
              <p className="text-sm text-stone-500">Brak uprawnień.</p>
            )}
          </Card>
          {can(user.role, "audit.read") && <AuditTrail entityType="lead" entityId={l.id} />}
        </div>
      </div>
    </>
  );
}
