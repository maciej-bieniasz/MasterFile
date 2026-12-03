import { DateField, FieldGrid, Fieldset, NumberField, SelectField, TextArea, TextField } from "@/components/fields";
import type { stonePurchases } from "@/db/schema";
import { DELIVERY_STATUS, PAYMENT_STATUS, options } from "@/lib/labels";

type Opt = { value: string; label: string }[];

export function PurchaseFields({ p, suppliers, settlement }: { p?: typeof stonePurchases.$inferSelect | null; suppliers: Opt; settlement: Opt }) {
  return (
    <div className="space-y-4">
      <Fieldset legend="Zakup">
        <FieldGrid cols={4}>
          <SelectField label="Dostawca" name="supplierId" options={suppliers} defaultValue={p?.supplierId} emptyLabel="– wybierz –" />
          <TextField label="Nr zamówienia u dostawcy" name="supplierOrderNo" defaultValue={p?.supplierOrderNo} />
          <DateField label="Data zakupu" name="purchaseDate" defaultValue={p?.purchaseDate} hint="puste = dziś" />
          <SelectField label="Waluta" name="currency" allowEmpty={false} defaultValue={p?.currency ?? "USD"} options={["USD", "EUR", "PLN"].map((c) => ({ value: c, label: c }))} />
          <NumberField label="Cena (w walucie)" name="price" defaultValue={p?.price} required />
          <NumberField label="Wysyłka (w walucie)" name="shippingFee" defaultValue={p?.shippingFee} hint="puste = domyślna dostawcy" />
          <NumberField label="Kurs" name="fxRate" defaultValue={p?.fxSource === "manual" ? p.fxRate : null} hint={p ? `zapisany: ${p.fxRate} (${p.fxSource})` : "puste = kurs NBP z dnia zakupu"} />
        </FieldGrid>
      </Fieldset>
      <Fieldset legend="Płatność i dostawa">
        <FieldGrid cols={4}>
          <SelectField label="Płatność" name="paymentStatus" options={options(PAYMENT_STATUS)} defaultValue={p?.paymentStatus ?? "to_pay"} />
          <TextField label="Konto / karta" name="paymentAccount" defaultValue={p?.paymentAccount} />
          <SelectField label="Dostawa" name="deliveryStatus" options={options(DELIVERY_STATUS)} defaultValue={p?.deliveryStatus ?? "awaiting_delivery"} />
          <SelectField label="Kod rozliczenia" name="settlementCode" options={settlement} defaultValue={p?.settlementCode} />
          <TextField
            label="Proformy / faktury"
            name="documents"
            defaultValue={(p?.documents ?? []).map((d) => d.number).join(", ")}
            hint="po przecinku; zaczynające się od „PRO” traktowane jako proforma"
            className="sm:col-span-2"
          />
        </FieldGrid>
        <div className="mt-3">
          <TextArea label="Notatki" name="notes" defaultValue={p?.notes} rows={2} />
        </div>
      </Fieldset>
    </div>
  );
}
