import { getDb } from "@/db/client";
import { ActionForm } from "@/components/action-form";
import { Card, PageHeader } from "@/components/ui";
import { requirePermission } from "@/server/auth/dal";
import { clientOptions } from "@/server/clients";
import { dictionaryOptions } from "@/server/common";
import { saveTicketAction } from "../actions";
import { TicketFields } from "../ticket-fields";

export const metadata = { title: "Nowe zlecenie serwisowe" };

export default async function NewTicketPage() {
  const user = await requirePermission("service.write");
  const { db } = await getDb();
  const [clients, types, priority] = await Promise.all([clientOptions(db, user), dictionaryOptions(db, "service_type"), dictionaryOptions(db, "priority")]);
  return (
    <>
      <PageHeader title="Nowe zlecenie serwisowe" back={{ href: "/serwis", label: "Serwis" }} />
      <Card>
        <ActionForm action={saveTicketAction.bind(null, null)} submitLabel="Dodaj">
          <TicketFields clients={clients} types={types} priority={priority} />
        </ActionForm>
      </Card>
    </>
  );
}
