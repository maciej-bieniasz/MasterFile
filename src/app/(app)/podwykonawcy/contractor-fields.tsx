import { Checkbox, FieldGrid, TextArea, TextField } from "@/components/fields";
import type { contractors, productionStages } from "@/db/schema";

export function ContractorFields({
  c,
  stages,
  showRates,
}: {
  c?: typeof contractors.$inferSelect | null;
  stages: (typeof productionStages.$inferSelect)[];
  showRates: boolean;
}) {
  const rates = (c?.rates as { note?: string } | null)?.note ?? null;
  return (
    <>
      <FieldGrid cols={2}>
        <TextField label="Nazwa / imię i nazwisko" name="name" defaultValue={c?.name} required />
        <TextField label="Kontakt" name="contact" defaultValue={c?.contact} placeholder="telefon, e-mail, adres" />
      </FieldGrid>
      <div>
        <div className="mb-1 text-sm text-stone-600">Specjalizacje (etapy produkcji)</div>
        <div className="flex flex-wrap gap-x-5 gap-y-1">
          {stages.map((s) => (
            <label key={s.code} className="flex items-center gap-1.5 text-sm">
              <input type="checkbox" name="specialties[]" value={s.code} defaultChecked={c?.specialties.includes(s.code)} />
              {s.label}
            </label>
          ))}
        </div>
      </div>
      {showRates && <TextArea label="Stawki (widoczne tylko dla administratora)" name="ratesNote" defaultValue={rates} rows={2} />}
      <Checkbox label="Aktywny" name="active" defaultChecked={c ? c.active : true} />
    </>
  );
}
