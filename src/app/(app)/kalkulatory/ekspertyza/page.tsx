import { getDb } from "@/db/client";
import { CalcForm } from "@/components/calc-form";
import { FieldGrid, Fieldset, NumberField, SelectField } from "@/components/fields";
import { PageHeader } from "@/components/ui";
import { APPRAISAL_FACTORS, type AppraisalFactor } from "@/domain/pricing";
import { requirePermission } from "@/server/auth/dal";
import { clientOptions } from "@/server/clients";
import { appraisalAction } from "../actions";

export const metadata = { title: "Kalkulator ekspertyzy" };

export default async function AppraisalCalcPage() {
  const user = await requirePermission("calculators.use");
  const { db } = await getDb();
  const clients = await clientOptions(db, user);
  return (
    <>
      <PageHeader
        title="Ekspertyza – wycena biżuterii"
        description="Poprawki względem arkusza: liczona wartość złota 750 (D16 było 0) i platyny w koszcie bazowym (D19 pomijało D17)."
        back={{ href: "/kalkulatory", label: "Kalkulatory" }}
      />
      <CalcForm action={appraisalAction}>
        <Fieldset legend="Składniki">
          <FieldGrid cols={3}>
            <NumberField label="Kamienie – wartość netto" name="stonesUsd" suffix="USD" />
            <NumberField label="Złoto 585" name="gold585Grams" suffix="g" />
            <NumberField label="Złoto 750" name="gold750Grams" suffix="g" />
            <NumberField label="Platyna 950" name="platinum950Grams" suffix="g" />
            <NumberField label="Praca jubilera" name="labour" suffix="zł" />
            <NumberField label="Marża" name="margin" suffix="%" defaultValue="30" />
          </FieldGrid>
        </Fieldset>
        <Fieldset legend="Korekty wartości (% kosztu bazowego)">
          <FieldGrid cols={2}>
            {(Object.keys(APPRAISAL_FACTORS) as AppraisalFactor[]).map((k) => (
              <NumberField key={k} label={APPRAISAL_FACTORS[k]} name={`adj_${k}`} suffix="%" />
            ))}
          </FieldGrid>
        </Fieldset>
        {clients && <SelectField label="Klient (do zapisu)" name="clientId" options={clients} />}
      </CalcForm>
    </>
  );
}
