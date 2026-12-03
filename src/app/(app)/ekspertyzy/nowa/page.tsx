import { getDb } from "@/db/client";
import { ActionForm } from "@/components/action-form";
import { Card, PageHeader } from "@/components/ui";
import { requirePermission } from "@/server/auth/dal";
import { clientOptions } from "@/server/clients";
import { saveAppraisalAction } from "../actions";
import { AppraisalFields } from "../appraisal-fields";

export const metadata = { title: "Nowa ekspertyza" };

export default async function NewAppraisalPage({ searchParams }: PageProps<"/ekspertyzy/nowa">) {
  const user = await requirePermission("appraisals.write");
  await searchParams;
  const { db } = await getDb();
  const clients = await clientOptions(db, user);
  return (
    <>
      <PageHeader title="Nowa ekspertyza" description="Numer nadawany automatycznie (EK-RRRR-NNNN); parametry rynkowe zapisywane z dnia wyceny." back={{ href: "/ekspertyzy", label: "Ekspertyzy" }} />
      <Card>
        <ActionForm action={saveAppraisalAction.bind(null, null)} submitLabel="Zapisz ekspertyzę">
          <AppraisalFields clients={clients} />
        </ActionForm>
      </Card>
    </>
  );
}
