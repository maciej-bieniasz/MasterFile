import { Checkbox, FieldGrid, SelectField, TextArea, TextField } from "@/components/fields";
import type { clients } from "@/db/schema";

type Client = typeof clients.$inferSelect;

export function ClientFields({ c }: { c?: Client | null }) {
  return (
    <>
      <FieldGrid>
        <TextField label="Imię i nazwisko / nazwa firmy" name="name" defaultValue={c?.name} required />
        <SelectField
          label="Typ"
          name="type"
          allowEmpty={false}
          defaultValue={c?.type ?? "b2c"}
          options={[
            { value: "b2c", label: "Klient indywidualny (B2C)" },
            { value: "b2b", label: "Firma (B2B)" },
          ]}
        />
        <TextField label="NIP" name="taxId" defaultValue={c?.taxId} />
        <TextField label="E-mail" name="email" type="email" defaultValue={c?.email} />
        <TextField label="Telefon" name="phone" defaultValue={c?.phone} />
        <TextField label="Źródło pozyskania" name="source" defaultValue={c?.source} placeholder="np. Google, Instagram, polecenie" />
      </FieldGrid>
      <TextArea label="Notatki" name="notes" defaultValue={c?.notes} />
      <div className="flex flex-wrap gap-6">
        <Checkbox label="Zgoda marketingowa" name="marketingConsent" defaultChecked={c?.marketingConsent} />
        <Checkbox label="Zapisz mimo podobnych klientów" name="ignoreDuplicates" />
      </div>
    </>
  );
}
