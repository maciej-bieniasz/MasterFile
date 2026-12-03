import { Checkbox, DateField, FieldGrid, Fieldset, NumberField, SelectField, TextArea, TextField } from "@/components/fields";
import type { workshopOrders } from "@/db/schema";

type Opt = { value: string; label: string }[];
export interface OrderFormOptions {
  /** Brak = pole „Klient” ukryte (bez dostępu do danych klientów); zapis nie zmienia klienta zlecenia. */
  clients?: Opt;
  priority: Opt;
  /** Brak = bez dostępu do klientów: pola typu zakupu, opinii i potencjału ukryte. */
  purchaseType?: Opt;
  goldColor: Opt;
  reviewStatus?: Opt;
  /** Pracownicy do wyboru projektanta i settera – tylko dla osób widzących wszystkie zlecenia (pola ukryte, gdy brak). */
  owners?: Opt;
}

export const ALLOY_OPTIONS = [
  { value: "585", label: "Złoto 585 (14K)" },
  { value: "750", label: "Złoto 750 (18K)" },
  { value: "950", label: "Platyna 950" },
];

export function OrderFields({
  o,
  opts,
  finance,
  defaultClientId,
  defaultOwnerId,
}: {
  o?: typeof workshopOrders.$inferSelect | null;
  opts: OrderFormOptions;
  finance: boolean;
  defaultClientId?: string;
  /** Projektant nowego zlecenia (domyślnie zakładający). */
  defaultOwnerId?: string;
}) {
  const spec = (o?.spec ?? {}) as Record<string, string | null>;
  return (
    <div className="space-y-4">
      <Fieldset legend="Zamówienie">
        <FieldGrid cols={4}>
          {opts.clients && (
            <SelectField label="Klient" name="clientId" options={opts.clients} defaultValue={o?.clientId ?? defaultClientId} emptyLabel="– wybierz –" className="sm:col-span-2" />
          )}
          <TextField label="Numer zamówienia" name="orderNo" defaultValue={o?.orderNo} hint="np. 01/02/2026" />
          <TextField label="Numer referencyjny" name="referenceNo" defaultValue={o?.referenceNo} hint="np. 020 (Dysk Google #)" />
          <DateField label="Data zamówienia" name="orderDate" defaultValue={o?.orderDate} hint="puste = dziś" />
          <DateField label="Termin realizacji" name="deadline" defaultValue={o?.deadline} hint="puste = data zamówienia + 35 dni" />
          <SelectField label="Priorytet" name="priority" options={opts.priority} defaultValue={o?.priority} />
          {opts.owners && (
            <>
              <SelectField label="Projektant" name="ownerId" options={opts.owners} defaultValue={o ? o.ownerId : defaultOwnerId} emptyLabel="– brak –" hint="konto pracownika" />
              <SelectField label="Setter" name="setterId" options={opts.owners} defaultValue={o?.setterId} emptyLabel="– brak –" hint="konto pracownika" />
            </>
          )}
          {opts.purchaseType && <SelectField label="Typ zakupu" name="purchaseType" options={opts.purchaseType} defaultValue={o?.purchaseType} />}
          {opts.reviewStatus && <SelectField label="Opinia" name="reviewStatus" options={opts.reviewStatus} defaultValue={o?.reviewStatus} />}
          {opts.purchaseType && (
            <div className="flex items-end pb-2">
              <Checkbox label="Wysoki potencjał" name="highPotential" defaultChecked={o?.highPotential} />
            </div>
          )}
        </FieldGrid>
      </Fieldset>
      <Fieldset legend="Projekt i specyfikacja (widoczne dla podwykonawców)">
        <FieldGrid cols={4}>
          <SelectField label="Stop" name="alloy" options={ALLOY_OPTIONS} defaultValue={o?.alloy ? String(o.alloy) : null} />
          <SelectField label="Kolor złota" name="goldColor" options={opts.goldColor} defaultValue={o?.goldColor} />
          <TextField label="Rozmiar" name="spec_size" defaultValue={spec.size} />
          <TextField label="Zdjęcie (link)" name="spec_referenceImage" defaultValue={spec.referenceImage} />
          <TextField label="Oprawa" name="spec_setting" defaultValue={spec.setting} />
          <TextField label="Łapki" name="spec_prongs" defaultValue={spec.prongs} />
          <TextField label="Grawer" name="spec_engraving" defaultValue={spec.engraving} />
          <div className="flex items-end pb-2">
            <Checkbox label="Metal powierzony przez klienta" name="clientSuppliedMetal" defaultChecked={o?.clientSuppliedMetal} />
          </div>
        </FieldGrid>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <TextArea label="Opis projektu" name="designDescription" defaultValue={o?.designDescription} />
          <TextArea label="Komentarze techniczne" name="spec_comments" defaultValue={spec.comments} />
        </div>
      </Fieldset>
      <Fieldset legend="Kamienie (opis z zamówienia)">
        <FieldGrid cols={4}>
          <TextField label="Kamień główny" name="mainStoneDescription" defaultValue={o?.mainStoneDescription} className="sm:col-span-2" />
          <NumberField label="Masa kamienia głównego" name="mainStoneCarat" defaultValue={o?.mainStoneCarat} suffix="ct" />
          <TextField label="Certyfikat" name="certificate" defaultValue={o?.certificate} />
          <TextField label="Kamienie boczne" name="sideStonesDescription" defaultValue={o?.sideStonesDescription} className="sm:col-span-2" />
          <NumberField label="Masa kamieni bocznych" name="sideStonesCarat" defaultValue={o?.sideStonesCarat} suffix="ct" />
        </FieldGrid>
      </Fieldset>
      {finance && (
        <Fieldset legend="Rozliczenie">
          <FieldGrid cols={4}>
            <NumberField label="Przychód netto" name="revenueNet" defaultValue={o?.revenueNet} suffix="zł" />
            <NumberField label="…albo brutto" name="revenueGross" suffix="zł" hint="przeliczone wg VAT, gdy netto puste" />
            <NumberField label="Stawka VAT" name="vatRate" defaultValue={o?.vatRate ?? "0.23"} hint="np. 0,23" />
            <DateField label="Data realizacji" name="completedAt" defaultValue={o?.completedAt} />
            <TextField
              label="Faktury / proformy"
              name="invoiceNumbers"
              defaultValue={(o?.invoices ?? []).map((i) => i.number).join(", ")}
              className="sm:col-span-2"
              hint="po przecinku"
            />
            <TextField label="Folder na Dysku Google" name="driveUrl" defaultValue={o?.driveUrl} className="sm:col-span-2" />
          </FieldGrid>
        </Fieldset>
      )}
      <TextArea label="Notatki wewnętrzne (niewidoczne dla podwykonawców)" name="internalNotes" defaultValue={o?.internalNotes} />
    </div>
  );
}
