"use client";

import { useActionState } from "react";
import { SortableTable } from "@/components/sortable-table";
import { importAction, type ImportState } from "./actions";

const COUNT_LABELS: Record<string, string> = {
  klienci: "Klienci",
  podwykonawcy: "Podwykonawcy",
  zlecenia: "Zlecenia pracowni",
  pozycjeKosztow: "Pozycje kosztów",
  dostawcy: "Dostawcy",
  zakupyKamieni: "Zakupy kamieni",
  kamienie: "Kamienie",
  sprzedazeKamieni: "Sprzedaże kamieni",
  kamienieDoZlecen: "Kamienie przypisane do zleceń",
  kamienieWSejfie: "Kamienie w sejfie",
  produkty: "Biżuteria (SKU)",
  ekspertyzy: "Ekspertyzy",
  serwis: "Zlecenia serwisowe",
  kosztyStale: "Koszty stałe (miesiąc × kategoria)",
};

export function ImportForm() {
  const [state, action, pending] = useActionState<ImportState, FormData>(importAction, {});
  const s = state.summary;
  return (
    <div className="space-y-4">
      <form action={action} className="space-y-3 border border-line bg-white p-5">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col text-sm">
            <span className="mb-1 text-xs text-stone-500">Plik .xlsx (eksport arkusza)</span>
            <input type="file" name="file" accept=".xlsx" required className="text-sm" />
          </label>
          <label className="flex flex-col text-sm">
            <span className="mb-1 text-xs text-stone-500">Rok dla dat zapisanych jako miesiąc</span>
            <input type="number" name="year" defaultValue={new Date().getFullYear()} className="w-28 rounded border border-line px-2 py-1.5" />
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          <button name="mode" value="dry_run" disabled={pending} className="inline-flex items-center justify-center border border-ink bg-transparent px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink transition-colors hover:bg-ink hover:text-white disabled:opacity-50">
            {pending ? "Przetwarzanie…" : "1. Sprawdź (próba, bez zapisu)"}
          </button>
          <button
            name="mode"
            value="commit"
            disabled={pending || state.mode !== "dry_run" || !!state.error}
            className="inline-flex items-center justify-center border border-taupe bg-taupe px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-white transition-colors hover:border-ink hover:bg-ink disabled:opacity-40"
            onClick={(e) => {
              if (!confirm("Zapisać dane w bazie? Operacja jest jednorazowa dla tego pliku.")) e.preventDefault();
            }}
          >
            2. Importuj (zapis)
          </button>
        </div>
        <p className="text-xs text-stone-500">Najpierw wykonaj próbę i przejrzyj raport. Przy zapisie wybierz ten sam plik ponownie. Arkusz Google nie jest modyfikowany.</p>
        {state.error && <p className="border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{state.error}</p>}
        {state.ok && <p className="border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-green-800">{state.ok}</p>}
      </form>

      {s && (
        <div className="grid gap-4 xl:grid-cols-2">
          <section className="border border-line bg-white p-5">
            <h2 className="mb-3 text-xl text-ink">{state.created ? "Zapisano" : "Do zaimportowania"}</h2>
            <SortableTable
              compact
              columns={[
                { key: "k", label: "Rodzaj" },
                { key: "n", label: "Liczba", align: "right" },
              ]}
              rows={Object.entries(state.created ?? s.counts).map(([k, v]) => ({
                id: k,
                cells: [COUNT_LABELS[k] ?? k, v],
                keys: [(COUNT_LABELS[k] ?? k).toLocaleLowerCase("pl"), Number(v)],
              }))}
            />
            <h3 className="mb-1 mt-4 text-sm font-medium">Uzgodnienie z arkuszem</h3>
            <ul className="space-y-1 text-xs">
              {s.reconciliation.map((r) => (
                <li key={r.label}>
                  {r.label}: arkusz <b>{r.sheet}</b>
                  {r.app && <> · aplikacja <b>{r.app}</b></>}
                </li>
              ))}
            </ul>
          </section>
          <section className="border border-line bg-white p-5">
            <h2 className="mb-3 text-xl text-ink">Zakładki</h2>
            <ul className="space-y-0.5 text-xs">
              {s.sheets.map((sh) => (
                <li key={sh.name}>
                  <span className={sh.action === "import" ? "text-green-800" : sh.action === "private" ? "text-red-800" : "text-stone-500"}>
                    {sh.action === "import" ? "✓ import" : sh.action === "private" ? "✕ prywatna" : "– pominięta"}
                  </span>{" "}
                  {sh.name}
                  {sh.rows !== undefined && ` (${sh.rows})`}
                  {sh.reason && <span className="text-stone-500"> – {sh.reason}</span>}
                </li>
              ))}
            </ul>
          </section>
          <section className="border border-line bg-white p-5 xl:col-span-2">
            <h2 className="mb-3 text-xl text-ink">Ostrzeżenia ({s.warnings.length})</h2>
            <div className="max-h-96 overflow-auto">
              <SortableTable
                compact
                columns={[
                  { key: "c", label: "Komórka", className: "whitespace-nowrap font-mono text-xs text-stone-600" },
                  { key: "m", label: "Komunikat", className: "text-xs" },
                ]}
                rows={s.warnings.map((w, i) => ({
                  id: String(i),
                  cells: [`${w.sheet}!${w.cell ?? ""}`, w.message],
                  keys: [`${w.sheet}!${w.cell ?? ""}`.toLocaleLowerCase("pl"), w.message.toLocaleLowerCase("pl")],
                }))}
                empty="Brak ostrzeżeń."
              />
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
