import { Select } from "@/components/listbox";
import { getDb } from "@/db/client";
import { ActionForm } from "@/components/action-form";
import { DateField, FieldGrid, TextField } from "@/components/fields";
import { Badge, Card, DataTable, PageHeader } from "@/components/ui";
import { STONE_CATEGORIES, STONE_CATEGORY_LABELS, type StoneCategory } from "@/domain/pricing";
import { formatDate, formatNum } from "@/lib/format";
import { activeMarginRuleSet, listRuleSets, rulesOf } from "@/server/admin";
import { requirePermission } from "@/server/auth/dal";
import { can } from "@/server/auth/policy";
import { str } from "@/server/common";
import { createRuleSetAction } from "../actions";
import { todayIso } from "@/domain/workflow";

export const metadata = { title: "Reguły marży" };

const range = (from: string | number | null, to: string | number | null) =>
  from === null && to === null ? "każda masa" : `${from === null ? "do" : `od ${formatNum(from, 2)}`}${to === null ? " ct wzwyż" : `${from === null ? "" : " do"} ${formatNum(to, 4)} ct`}`;

export default async function MarginRulesPage({ searchParams }: PageProps<"/ustawienia/marze">) {
  const user = await requirePermission("rates.read");
  const sp = await searchParams;
  const { db } = await getDb();
  const [sets, active] = await Promise.all([listRuleSets(db), activeMarginRuleSet(db)]);
  const shownId = str(sp.wersja) ?? active?.id;
  const shown = shownId ? await rulesOf(db, shownId) : [];
  const shownSet = sets.find((s) => s.id === shownId);
  const editable = can(user.role, "margins.write");
  const blankRows = 4;

  return (
    <>
      <PageHeader
        title="Reguły marży (mnożniki ceny kamieni)"
        description="Jedno źródło mnożników dla kalkulatorów (zastępuje IFS z kalkulator!H30/H31 i zakładkę „marża”). Wycena zapisuje wersję, z której liczyła."
      />
      <div className="grid gap-4 lg:grid-cols-[1fr_2fr]">
        <Card title="Wersje">
          <ul className="space-y-1 text-sm">
            {sets.map((s) => (
              <li key={s.id}>
                <a href={`?wersja=${s.id}`} className={s.id === shownId ? "font-medium" : "underline"}>
                  {s.version}
                </a>{" "}
                <span className="text-xs text-stone-500">od {formatDate(s.validFrom)}</span> {s.id === active?.id && <Badge color="green">obowiązuje</Badge>}
                {s.note && <div className="text-xs text-stone-500">{s.note}</div>}
              </li>
            ))}
          </ul>
        </Card>
        <Card title={`Reguły: ${shownSet?.version ?? "–"}`}>
          <DataTable
            rows={shown}
            columns={[
              { key: "c", label: "Kategoria", render: (r) => STONE_CATEGORY_LABELS[r.category] },
              { key: "r", label: "Masa", render: (r) => range(r.caratFrom, r.caratTo) },
              { key: "m", label: "Mnożnik", align: "right", render: (r) => `× ${formatNum(r.multiplier, 2)}` },
            ]}
          />
        </Card>
      </div>
      {editable && (
        <Card title="Nowa wersja reguł (na bazie wyświetlanej)" className="mt-4">
          <ActionForm action={createRuleSetAction} submitLabel="Zapisz nową wersję" confirm="Zapisać nową wersję reguł marży?">
            <FieldGrid cols={3}>
              <TextField label="Nazwa wersji" name="version" required defaultValue={`${todayIso()}`} />
              <DateField label="Obowiązuje od" name="validFrom" defaultValue={todayIso()} />
              <TextField label="Notatka" name="note" placeholder="co się zmieniło" />
            </FieldGrid>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-stone-500">
                  <tr>
                    <th className="font-normal">Kategoria</th>
                    <th className="font-normal">Masa od (ct)</th>
                    <th className="font-normal">Masa do (ct)</th>
                    <th className="font-normal">Mnożnik</th>
                  </tr>
                </thead>
                <tbody>
                  {[...shown, ...Array.from({ length: blankRows }, () => null)].map((r, i) => (
                    <tr key={i}>
                      <td className="py-0.5 pr-2">
                        <Select
                          name="category[]"
                          label="Kategoria"
                          size="sm"
                          defaultValue={r?.category ?? null}
                          options={STONE_CATEGORIES.map((c: StoneCategory) => ({ value: c, label: STONE_CATEGORY_LABELS[c] }))}
                        />
                      </td>
                      <td className="py-0.5 pr-2">
                        <input name="caratFrom[]" defaultValue={r?.caratFrom?.toString().replace(".", ",") ?? ""} className="w-24 rounded border border-line px-1 py-1" />
                      </td>
                      <td className="py-0.5 pr-2">
                        <input name="caratTo[]" defaultValue={r?.caratTo?.toString().replace(".", ",") ?? ""} className="w-24 rounded border border-line px-1 py-1" />
                      </td>
                      <td className="py-0.5">
                        <input name="multiplier[]" defaultValue={r?.multiplier?.toString().replace(".", ",") ?? ""} className="w-24 rounded border border-line px-1 py-1" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-stone-500">Puste „od/do” = brak granicy. Wiersze bez kategorii lub mnożnika są pomijane.</p>
          </ActionForm>
        </Card>
      )}
    </>
  );
}
