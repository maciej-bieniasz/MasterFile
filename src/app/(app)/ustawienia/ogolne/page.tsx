import { getDb } from "@/db/client";
import { ActionForm } from "@/components/action-form";
import { FieldGrid, Fieldset, NumberField } from "@/components/fields";
import { Card, PageHeader } from "@/components/ui";
import { DEFAULT_CATAWIKI, getSetting, type CatawikiConfig } from "@/server/admin";
import { requirePermission } from "@/server/auth/dal";
import { loadSettings } from "@/server/market/service";
import { saveCatawikiAction, saveSettingsAction } from "../actions";

export const metadata = { title: "Ustawienia" };

export default async function SettingsPage() {
  await requirePermission("settings.write");
  const { db } = await getDb();
  const [s, cw] = await Promise.all([loadSettings(db), getSetting<CatawikiConfig>(db, "catawiki", DEFAULT_CATAWIKI)]);
  const tiers = [...cw.fixedFeeTiers, ...Array.from({ length: 3 }, () => null)];
  return (
    <>
      <PageHeader title="Ustawienia" description="Stałe dotąd wpisane w formuły arkusza. Zmiana dotyczy nowych wycen; zapisane wyceny mają swoją migawkę." />
      <div className="grid gap-4 xl:grid-cols-[3fr_2fr]">
        <Card>
          <ActionForm action={saveSettingsAction}>
            <Fieldset legend="Podatki i przeliczniki">
              <FieldGrid cols={3}>
                <NumberField label="Stawka VAT" name="vatRate" defaultValue={s.vatRate} hint="ułamek, np. 0,23" />
                <NumberField label="Przelicznik ct → g" name="caratToGram" defaultValue={s.caratToGram} />
                <NumberField label="Domyślny termin zlecenia" name="defaultDeadlineDays" defaultValue={s.defaultDeadlineDays} suffix="dni" />
              </FieldGrid>
            </Fieldset>
            <Fieldset legend="Kalkulator pierścionka">
              <FieldGrid cols={2}>
                <NumberField label="Mnożnik złota – wariant I" name="ringIMarkup" defaultValue={s.ringIMarkup} />
                <NumberField label="Mnożnik złota – wariant II" name="ringIIGoldMarkup" defaultValue={s.ringIIGoldMarkup} />
                <NumberField label="Mnożnik złota – pracownia" name="workshopGoldMarkup" defaultValue={s.workshopGoldMarkup} />
                <NumberField label="Stała marża (wariant II, pracownia)" name="workshopFixedMargin" defaultValue={s.workshopFixedMargin} suffix="zł" />
              </FieldGrid>
            </Fieldset>
            <Fieldset legend="Obrączki">
              <FieldGrid cols={2}>
                <NumberField label="Narzut na złoto (marża w materiale)" name="bandsGoldMarkup" defaultValue={s.bandsGoldMarkup} />
                <NumberField label="Marża kwotowa (marża w materiale)" name="bandsFixedMargin" defaultValue={s.bandsFixedMargin} suffix="zł" />
                <NumberField label="Mnożnik całości (wariant ×1,5)" name="bandsTotalMarkup" defaultValue={s.bandsTotalMarkup} />
                <NumberField label="Ubytek złota przy odlewie" name="castingLoss" defaultValue={s.castingLoss} hint="ułamek, np. 0,1" />
              </FieldGrid>
            </Fieldset>
            <Fieldset legend="Skup i komis">
              <FieldGrid cols={2}>
                <NumberField label="Współczynnik skupu złota" name="buybackRatio" defaultValue={s.buybackRatio} hint="np. 0,9 = 90% ceny 999" />
                <NumberField label="Wartość komisowa" name="commissionValueRatio" defaultValue={s.commissionValueRatio} hint="ułamek wartości rynkowej" />
              </FieldGrid>
            </Fieldset>
            <Fieldset legend="Ocena zysku brutto zlecenia (zł)">
              <FieldGrid cols={3}>
                <NumberField label="Poniżej = do odrzucenia" name="gpLow" defaultValue={s.grossProfitThresholds.low} />
                <NumberField label="Do = standard" name="gpStandard" defaultValue={s.grossProfitThresholds.standard} />
                <NumberField label="Do = atrakcyjne (powyżej: wysoka wartość)" name="gpHigh" defaultValue={s.grossProfitThresholds.high} />
              </FieldGrid>
            </Fieldset>
          </ActionForm>
        </Card>
        <Card title="Catawiki">
          <ActionForm action={saveCatawikiAction}>
            <FieldGrid cols={2}>
              <NumberField label="Prowizja Catawiki" name="commissionRate" defaultValue={cw.commissionRate} hint="np. 0,125" />
              <NumberField label="Prowizja własna" name="ownCommissionRate" defaultValue={cw.ownCommissionRate} hint="np. 0,10" />
            </FieldGrid>
            <table className="w-full text-sm">
              <thead className="text-left text-stone-500">
                <tr>
                  <th className="font-normal">Cena od (EUR)</th>
                  <th className="font-normal">Opłata stała (EUR)</th>
                </tr>
              </thead>
              <tbody>
                {tiers.map((t, i) => (
                  <tr key={i}>
                    <td className="py-0.5 pr-2">
                      <input name="fromEur[]" defaultValue={t ? String(t.fromEur).replace(".", ",") : ""} className="w-full rounded border border-line px-1 py-1" />
                    </td>
                    <td className="py-0.5">
                      <input name="feeEur[]" defaultValue={t ? String(t.feeEur).replace(".", ",") : ""} className="w-full rounded border border-line px-1 py-1" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ActionForm>
        </Card>
      </div>
    </>
  );
}
