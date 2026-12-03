import { ActionForm } from "@/components/action-form";
import { Card, PageHeader } from "@/components/ui";
import { requirePermission } from "@/server/auth/dal";
import { saveClientAction } from "../actions";
import { ClientFields } from "../client-fields";

export const metadata = { title: "Nowy klient" };

export default async function NewClientPage() {
  await requirePermission("clients.write");
  return (
    <>
      <PageHeader title="Nowy klient" back={{ href: "/klienci", label: "Klienci" }} />
      <Card>
        <ActionForm action={saveClientAction.bind(null, null)} submitLabel="Dodaj klienta">
          <ClientFields />
        </ActionForm>
      </Card>
    </>
  );
}
