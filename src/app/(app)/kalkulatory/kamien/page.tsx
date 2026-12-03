import { CalcForm } from "@/components/calc-form";
import { FieldGrid, NumberField, SelectField } from "@/components/fields";
import { PageHeader } from "@/components/ui";
import { STONE_CATEGORIES, STONE_CATEGORY_LABELS } from "@/domain/pricing";
import { requirePermission } from "@/server/auth/dal";
import { diamondAction } from "../actions";

export const metadata = { title: "Wycena kamienia" };

export default async function DiamondCalcPage() {
  await requirePermission("calculators.use");
  return (
    <>
      <PageHeader
        title="Wycena kamienia do sprzedaży"
        description="Cena = zakup × mnożnik + dostawa, przeliczona po kursie i z VAT (poprawka B13: brutto liczone z właściwego wiersza)."
        back={{ href: "/kalkulatory", label: "Kalkulatory" }}
      />
      <CalcForm action={diamondAction}>
        <FieldGrid cols={2}>
          <NumberField label="Cena zakupu" name="priceUsd" suffix="USD" required />
          <NumberField label="Dostawa" name="deliveryUsd" suffix="USD" defaultValue="0" />
          <SelectField label="Kategoria" name="category" allowEmpty={false} options={STONE_CATEGORIES.map((c) => ({ value: c, label: STONE_CATEGORY_LABELS[c] }))} />
          <NumberField label="Masa" name="carat" suffix="ct" hint="do wyboru mnożnika z reguł" />
          <NumberField label="Mnożnik ręczny" name="multiplier" hint="puste = wg reguł marży" />
        </FieldGrid>
      </CalcForm>
    </>
  );
}
