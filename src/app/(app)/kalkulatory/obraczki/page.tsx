import { getDb } from "@/db/client";
import { CalcForm } from "@/components/calc-form";
import { FieldGrid, Fieldset, NumberField, SelectField } from "@/components/fields";
import { PageHeader } from "@/components/ui";
import { STONE_CATEGORIES, STONE_CATEGORY_LABELS } from "@/domain/pricing";
import { requirePermission } from "@/server/auth/dal";
import { clientOptions } from "@/server/clients";
import { bandsAction } from "../actions";

export const metadata = { title: "Obrączki" };

export default async function BandsPage() {
  const user = await requirePermission("calculators.use");
  const { db } = await getDb();
  const clients = await clientOptions(db, user);
  return (
    <>
      <PageHeader title="Obrączki ślubne" back={{ href: "/kalkulatory", label: "Kalkulatory" }} />
      <CalcForm action={bandsAction}>
        <SelectField
          label="Wariant"
          name="variant"
          allowEmpty={false}
          options={[
            { value: "material", label: "Marża w materiale (kamienie × mnożnik, złoto ×1,5 + marża kwotowa)" },
            { value: "total", label: "Marża ×1,5 na całości" },
          ]}
        />
        <Fieldset legend="Kamienie">
          <FieldGrid cols={2}>
            <NumberField label="Cena zakupu netto" name="stonesUsd" suffix="USD" defaultValue="0" />
            <SelectField label="Kategoria (mnożnik)" name="stonesCategory" allowEmpty={false} defaultValue="melee_natural" options={STONE_CATEGORIES.map((c) => ({ value: c, label: STONE_CATEGORY_LABELS[c] }))} />
          </FieldGrid>
        </Fieldset>
        <Fieldset legend="Złoto i robocizna">
          <FieldGrid cols={3}>
            <NumberField label="Złoto 585 (para)" name="gold585Grams" suffix="g" />
            <NumberField label="Złoto 750 (para)" name="gold750Grams" suffix="g" />
            <NumberField label="Wykonanie" name="making" suffix="zł" defaultValue="260" />
            <NumberField label="Grawer" name="engraving" suffix="zł" defaultValue="60" />
            <NumberField label="Rodowanie" name="rhodium" suffix="zł" defaultValue="0" />
            <NumberField label="Zakucie kamieni" name="stoneSetting" suffix="zł" defaultValue="0" />
            <NumberField label="Matowienie" name="matting" suffix="zł" defaultValue="200" />
          </FieldGrid>
        </Fieldset>
        {clients && <SelectField label="Klient (do zapisu)" name="clientId" options={clients} />}
      </CalcForm>
    </>
  );
}
