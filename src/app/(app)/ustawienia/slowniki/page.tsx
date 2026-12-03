import { getDb } from "@/db/client";
import { ActionForm } from "@/components/action-form";
import { Checkbox, NumberField, TextField } from "@/components/fields";
import { Card, PageHeader, Tabs } from "@/components/ui";
import { DICTIONARY_KINDS, listDictionary } from "@/server/admin";
import { requirePermission } from "@/server/auth/dal";
import { stageList, str } from "@/server/common";
import { saveDictionaryAction, saveStageDefAction } from "../actions";

export const metadata = { title: "Słowniki" };

export default async function DictionariesPage({ searchParams }: PageProps<"/ustawienia/slowniki">) {
  await requirePermission("dictionaries.write");
  const sp = await searchParams;
  const kind = str(sp.rodzaj) ?? "stages";
  const { db } = await getDb();
  const tabs = [{ key: "stages", label: "Etapy produkcji", href: "?rodzaj=stages" }, ...Object.entries(DICTIONARY_KINDS).map(([k, label]) => ({ key: k, label, href: `?rodzaj=${k}` }))];

  return (
    <>
      <PageHeader title="Słowniki" description="Listy wyboru z arkusza (walidacje danych) – edytowalne bez zmian w kodzie. Wpisów się nie usuwa, tylko dezaktywuje." />
      <div className="overflow-x-auto">
        <Tabs tabs={tabs} active={kind} />
      </div>
      {kind === "stages" ? <Stages /> : <Dictionary kind={kind} />}
    </>
  );

  async function Stages() {
    const stages = await stageList(db);
    return (
      <div className="space-y-2">
        {[...stages, null].map((s) => (
          <Card key={s?.code ?? "new"}>
            <ActionForm action={saveStageDefAction.bind(null, s?.code ?? null)} submitLabel={s ? "Zapisz" : "Dodaj etap"} className="flex flex-wrap items-end gap-3">
              <TextField label={s ? `Etap (${s.code})` : "Nowy etap"} name="label" defaultValue={s?.label} required />
              <div className="w-28">
                <NumberField label="Kolejność" name="seq" defaultValue={s?.seq ?? (stages.at(-1)?.seq ?? 0) + 10} />
              </div>
              {s ? <Checkbox label="Aktywny (domyślnie w nowych zleceniach)" name="active" defaultChecked={s.active} /> : <input type="hidden" name="active" value="on" />}
            </ActionForm>
          </Card>
        ))}
      </div>
    );
  }

  async function Dictionary({ kind }: { kind: string }) {
    const rows = await listDictionary(db, kind);
    return (
      <div className="space-y-2">
        {[...rows, null].map((r) => (
          <Card key={r?.id ?? "new"}>
            <ActionForm action={saveDictionaryAction.bind(null, kind)} submitLabel={r ? "Zapisz" : "Dodaj"} className="flex flex-wrap items-end gap-3">
              {r && <input type="hidden" name="id" value={r.id} />}
              <TextField label={r ? `Etykieta (kod: ${r.code})` : "Nowa pozycja"} name="label" defaultValue={r?.label} required />
              {!r && <TextField label="Kod (opcjonalnie)" name="code" />}
              <div className="w-28">
                <NumberField label="Kolejność" name="sortOrder" defaultValue={r?.sortOrder ?? rows.length} />
              </div>
              {r ? <Checkbox label="Aktywna" name="active" defaultChecked={r.active} /> : <input type="hidden" name="active" value="on" />}
              {r?.description && <span className="text-xs text-amber-800">{r.description}</span>}
            </ActionForm>
          </Card>
        ))}
      </div>
    );
  }
}
