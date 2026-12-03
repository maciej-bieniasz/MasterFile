import { DateField, FieldGrid, Fieldset, NumberField, SelectField, TextArea, TextField } from "@/components/fields";
import type { appraisals } from "@/db/schema";
import { APPRAISAL_FACTORS, type AppraisalFactor } from "@/domain/pricing";
import type { AppraisalInputs } from "@/server/services";

const ITEM_TYPES = ["pierścionek", "kolczyki", "naszyjnik", "bransoletka", "obrączka", "kamień luzem", "pozostałe"].map((v) => ({ value: v, label: v }));

export function AppraisalFields({ a, clients }: { a?: typeof appraisals.$inferSelect | null; clients: { value: string; label: string }[] | null }) {
  const i = (a?.inputs ?? {}) as Partial<AppraisalInputs>;
  return (
    <div className="space-y-4">
      <Fieldset legend="Ekspertyza">
        <FieldGrid cols={3}>
          {clients && <SelectField label="Klient" name="clientId" options={clients} defaultValue={a?.clientId} />}
          <DateField label="Data" name="appraisalDate" defaultValue={a?.appraisalDate} hint="puste = dziś" />
          <SelectField label="Wyrób" name="itemType" options={ITEM_TYPES} defaultValue={a?.itemType} />
        </FieldGrid>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <TextArea label="Opis wyrobu" name="description" defaultValue={a?.description} />
          <TextArea label="Kamienie (parametry, certyfikaty)" name="stonesDescription" defaultValue={i.stonesDescription} />
        </div>
      </Fieldset>
      <Fieldset legend="Wycena">
        <FieldGrid cols={3}>
          <NumberField label="Kamienie – wartość netto" name="stonesUsd" defaultValue={i.stonesUsd} suffix="USD" hint="np. Rapaport −30%" />
          <NumberField label="Złoto 585" name="gold585Grams" defaultValue={i.gold585Grams} suffix="g" />
          <NumberField label="Złoto 750" name="gold750Grams" defaultValue={i.gold750Grams} suffix="g" />
          <NumberField label="Platyna 950" name="platinum950Grams" defaultValue={i.platinum950Grams} suffix="g" />
          <NumberField label="Praca jubilera" name="labour" defaultValue={i.labour} suffix="zł" />
          <NumberField label="Marża" name="marginPct" defaultValue={i.marginPct ?? "30"} suffix="%" />
        </FieldGrid>
      </Fieldset>
      <Fieldset legend="Korekty (% kosztu bazowego)">
        <FieldGrid cols={2}>
          {(Object.keys(APPRAISAL_FACTORS) as AppraisalFactor[]).map((k) => (
            <NumberField key={k} label={APPRAISAL_FACTORS[k]} name={`adj_${k}`} defaultValue={i.adjustments?.[k]} suffix="%" />
          ))}
        </FieldGrid>
      </Fieldset>
      <Fieldset legend="Na dokumencie">
        <FieldGrid cols={3}>
          <NumberField label="Kwota końcowa na ekspertyzie" name="finalValue" defaultValue={a?.finalValue} suffix="zł" hint="puste = wartość rynkowa zaokrąglona do 10 zł" />
          <TextField label="Uzasadnienie zmiany kwoty" name="finalValueReason" defaultValue={a?.finalValueReason} />
          <NumberField label="Opłata za ekspertyzę (netto)" name="fee" defaultValue={a?.fee} suffix="zł" />
        </FieldGrid>
      </Fieldset>
    </div>
  );
}
