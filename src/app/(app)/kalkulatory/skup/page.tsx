import { getDb } from "@/db/client";
import { CalcForm } from "@/components/calc-form";
import { FieldGrid, NumberField, SelectField } from "@/components/fields";
import { PageHeader } from "@/components/ui";
import { requirePermission } from "@/server/auth/dal";
import { can } from "@/server/auth/policy";
import { clientOptions } from "@/server/clients";
import { loadSettings } from "@/server/market/service";
import { buybackAction } from "../actions";

export const metadata = { title: "Skup złota" };

export default async function BuybackCalcPage() {
  const user = await requirePermission("calculators.use");
  const { db } = await getDb();
  const [clients, s] = await Promise.all([clientOptions(db, user), loadSettings(db)]);
  return (
    <>
      <PageHeader
        title="Skup złota"
        description="Zawartość czystego złota = masa × próba / 1000 (arkusz dzielił przez 999)."
        back={{ href: "/kalkulatory", label: "Kalkulatory" }}
      />
      <CalcForm
        action={buybackAction}
        canSave={false}
        extraButtons={
          can(user, "service.write") ? (
            <button name="register" value="1" className="rounded border border-line bg-white px-4 py-2 text-sm hover:bg-stone-50">
              Policz i zapisz transakcję skupu
            </button>
          ) : null
        }
      >
        <FieldGrid cols={3}>
          {[999, 750, 585, 500, 375, 333].map((f) => (
            <NumberField key={f} label={`Próba ${f}`} name={`g${f}`} suffix="g" />
          ))}
        </FieldGrid>
        <FieldGrid cols={2}>
          <NumberField label="Współczynnik skupu" name="ratio" defaultValue={s.buybackRatio} hint="ułamek ceny złota czystego" />
          {clients && <SelectField label="Klient" name="clientId" options={clients} />}
        </FieldGrid>
      </CalcForm>
    </>
  );
}
