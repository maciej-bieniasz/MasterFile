import { FieldGrid, SelectField, TextArea, TextField } from "@/components/fields";
import type { leads } from "@/db/schema";
import { LEAD_STATUS, options } from "@/lib/labels";

export function LeadFields({ l, channels }: { l?: typeof leads.$inferSelect | null; channels: { value: string; label: string }[] }) {
  return (
    <div className="space-y-3">
      <FieldGrid cols={3}>
        <TextField label="Imię / nazwa" name="name" defaultValue={l?.name} required />
        <TextField label="Telefon" name="phone" defaultValue={l?.phone} />
        <TextField label="E-mail" name="email" defaultValue={l?.email} />
        <SelectField label="Kanał" name="channel" options={channels} defaultValue={l?.channel} />
        <SelectField label="Status" name="status" options={options(LEAD_STATUS)} defaultValue={l?.status ?? "new"} allowEmpty={false} />
      </FieldGrid>
      <TextArea label="Potrzeba" name="need" defaultValue={l?.need} rows={2} />
      <TextArea label="Notatki" name="notes" defaultValue={l?.notes} rows={2} />
    </div>
  );
}
