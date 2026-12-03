import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import { ActionForm } from "@/components/action-form";
import { AttachmentsCard } from "@/components/attachments";
import { AuditTrail } from "@/components/audit-trail";
import { Badge, Card, PageHeader } from "@/components/ui";
import { TICKET_STATUS } from "@/lib/labels";
import { requirePermission } from "@/server/auth/dal";
import { can, seesClients } from "@/server/auth/policy";
import { clientOptions } from "@/server/clients";
import { dictionaryLabels, dictionaryOptions } from "@/server/common";
import { getTicket } from "@/server/services";
import { saveTicketAction } from "../actions";
import { TicketFields } from "../ticket-fields";

export default async function TicketPage({ params }: PageProps<"/serwis/[id]">) {
  const user = await requirePermission("service.read");
  const { id } = await params;
  const { db } = await getDb();
  const data = await getTicket(db, id, { client: seesClients(user) });
  if (!data) notFound();
  const { t } = data;
  const write = can(user, "service.write");
  const [clients, types, priority, typeLabels] = await Promise.all([
    clientOptions(db, user),
    dictionaryOptions(db, "service_type"),
    dictionaryOptions(db, "priority"),
    dictionaryLabels(db, "service_type"),
  ]);
  return (
    <>
      <PageHeader
        title={`${typeLabels[t.serviceType] ?? t.serviceType}${t.item ? `: ${t.item}` : ""}`}
        description={seesClients(user) ? data.client ? <Link className="underline" href={`/klienci/${data.client.id}`}>{data.client.name}</Link> : "bez klienta" : undefined}
        back={{ href: "/serwis", label: "Serwis" }}
        actions={<Badge color={TICKET_STATUS[t.status].color}>{TICKET_STATUS[t.status].label}</Badge>}
      />
      <div className="grid gap-4 xl:grid-cols-[3fr_2fr]">
        <Card>
          <ActionForm action={saveTicketAction.bind(null, t.id)} hideSubmit={!write}>
            <TicketFields t={t} clients={clients} types={types} priority={priority} />
          </ActionForm>
        </Card>
        <div className="space-y-4">
          <AttachmentsCard entityType="service" entityId={t.id} files={data.files} canWrite={write} />
          {can(user, "audit.read") && <AuditTrail entityType="service" entityId={t.id} />}
        </div>
      </div>
    </>
  );
}
