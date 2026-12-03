import { CalcForm } from "@/components/calc-form";
import { FieldGrid, NumberField, SelectField } from "@/components/fields";
import { PageHeader } from "@/components/ui";
import { requirePermission } from "@/server/auth/dal";
import { catawikiAction } from "../actions";

export const metadata = { title: "Catawiki" };

export default async function CatawikiPage() {
  await requirePermission("calculators.use");
  return (
    <>
      <PageHeader title="Catawiki" description="Prowizje i progi opłat w Ustawieniach." back={{ href: "/kalkulatory", label: "Kalkulatory" }} />
      <CalcForm action={catawikiAction}>
        <FieldGrid cols={2}>
          <SelectField
            label="Co liczymy"
            name="mode"
            allowEmpty={false}
            options={[
              { value: "payout", label: "Wypłata z ceny sprzedaży" },
              { value: "listing", label: "Cena wystawienia dla docelowej wypłaty" },
            ]}
          />
          <NumberField label="Kwota" name="amount" suffix="zł" required />
        </FieldGrid>
      </CalcForm>
    </>
  );
}
