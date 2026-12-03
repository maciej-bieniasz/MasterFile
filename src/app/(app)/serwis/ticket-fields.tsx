import { DateField, FieldGrid, NumberField, SelectField, TextArea, TextField } from "@/components/fields";
import type { serviceTickets } from "@/db/schema";
import { TICKET_STATUS, options } from "@/lib/labels";

type Opt = { value: string; label: string }[];

export function TicketFields({ t, clients, types, priority }: { t?: typeof serviceTickets.$inferSelect | null; clients: Opt | null; types: Opt; priority: Opt }) {
  return (
    <div className="space-y-3">
      <FieldGrid cols={3}>
        {clients && <SelectField label="Klient" name="clientId" options={clients} defaultValue={t?.clientId} />}
        <SelectField label="Typ usługi" name="serviceType" options={types} defaultValue={t?.serviceType} allowEmpty={false} />
        <TextField label="Przedmiot" name="item" defaultValue={t?.item} />
        <SelectField label="Priorytet" name="priority" options={priority} defaultValue={t?.priority} />
        <SelectField label="Status" name="status" options={options(TICKET_STATUS)} defaultValue={t?.status ?? "todo"} allowEmpty={false} />
        <DateField label="Przyjęte" name="receivedAt" defaultValue={t?.receivedAt} hint="puste = dziś" />
        <DateField label="Termin" name="deadline" defaultValue={t?.deadline} />
        <NumberField label="Przychód netto" name="revenueNet" defaultValue={t?.revenueNet} suffix="zł" />
        <NumberField label="…albo brutto" name="revenueGross" suffix="zł" />
        <NumberField label="Wypłacono klientowi (skup/komis)" name="payout" defaultValue={t?.payout} suffix="zł" />
      </FieldGrid>
      <TextArea label="Uwagi" name="notes" defaultValue={t?.notes} />
    </div>
  );
}
