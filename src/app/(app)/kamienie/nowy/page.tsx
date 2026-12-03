import { ActionForm } from "@/components/action-form";
import { NumberField } from "@/components/fields";
import { Card, PageHeader } from "@/components/ui";
import { requirePermission } from "@/server/auth/dal";
import { saveStoneAction } from "../actions";
import { StoneFields } from "../stone-fields";

export const metadata = { title: "Nowy kamień" };

export default async function NewStonePage() {
  await requirePermission("stones.write");
  return (
    <>
      <PageHeader
        title="Kamień spoza zakupu"
        description="Np. kamień klienta do oprawy albo stan początkowy magazynu. Zakupy od dostawców dodawaj w „Zakupy kamieni”."
        back={{ href: "/kamienie", label: "Magazyn" }}
      />
      <Card>
        <ActionForm action={saveStoneAction.bind(null, null)} submitLabel="Dodaj kamień">
          <StoneFields />
          <div className="max-w-xs">
            <NumberField label="Koszt PLN (opcjonalnie)" name="costPln" suffix="zł" />
          </div>
        </ActionForm>
      </Card>
    </>
  );
}
