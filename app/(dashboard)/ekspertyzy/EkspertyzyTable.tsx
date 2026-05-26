"use client";

import { useState, useTransition } from "react";
import { Plus, Search, Pencil, Trash2, X, Check } from "lucide-react";
import type { Appraisal } from "@/app/generated/prisma/client";

export default function EkspertyzyTable({ initialData }: { initialData: Appraisal[] }) {
  const [data, setData] = useState(initialData);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Appraisal | null>(null);
  const [form, setForm] = useState<Partial<Appraisal>>({});
  const [isPending, startTransition] = useTransition();

  const filtered = data.filter((a) =>
    [a.wyrob, a.parametry, a.cut, a.komentarz].join(" ").toLowerCase().includes(search.toLowerCase())
  );

  function openNew() {
    setForm({ kursUsd: 3.9, marza: 0.4 });
    setEditing(null);
    setShowForm(true);
  }

  function openEdit(a: Appraisal) {
    setForm({ ...a });
    setEditing(a);
    setShowForm(true);
  }

  function handleChange(key: keyof Appraisal, val: string) {
    setForm((f) => ({ ...f, [key]: val === "" ? null : val }));
  }

  function calcTotal(f: Partial<Appraisal>): number | null {
    const stone = (f.kamienCentralnyCt ?? 0) * (f.valuePerCtUsd ?? 0) * (f.kursUsd ?? 3.9);
    const goldVal = (f.masaZlota ?? 0) * (f.proba ? f.proba / 1000 : 0) * ((f.cenaZlotaUncja ?? 0) / 31.1);
    const labor = f.kosztPracyJubilerskiej ?? 0;
    const total = (stone + goldVal + labor) * (1 + (f.marza ?? 0.4));
    return isNaN(total) ? null : Math.round(total);
  }

  function handleSubmit() {
    startTransition(async () => {
      const endpoint = editing ? `/api/appraisals/${editing.id}` : "/api/appraisals";
      const method = editing ? "PUT" : "POST";
      const payload = { ...form, kwotaFinal: calcTotal(form) };
      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) return;
      const saved = await res.json();
      if (editing) {
        setData((d) => d.map((a) => (a.id === saved.id ? saved : a)));
      } else {
        setData((d) => [saved, ...d]);
      }
      setShowForm(false);
    });
  }

  function handleDelete(id: string) {
    if (!confirm("Usunąć ekspertyzę?")) return;
    startTransition(async () => {
      await fetch(`/api/appraisals/${id}`, { method: "DELETE" });
      setData((d) => d.filter((a) => a.id !== id));
    });
  }

  const fmt = (n: number | null) =>
    n != null ? `${n.toLocaleString("pl-PL")} zł` : "—";
  const fmtDate = (d: Date | null) =>
    d ? new Date(d).toLocaleDateString("pl-PL") : "—";

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Ekspertyzy</h1>
          <p className="text-gray-500 text-sm mt-0.5">{data.length} wycen</p>
        </div>
        <button onClick={openNew} className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors">
          <Plus className="w-4 h-4" /> Nowa ekspertyza
        </button>
      </div>

      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input type="text" placeholder="Szukaj..." value={search} onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white" />
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200 text-left">
                <th className="px-4 py-3 font-semibold text-gray-600">Data</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Wyrób</th>
                <th className="px-4 py-3 font-semibold text-gray-600">ct (główny)</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Parametry</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Szlif</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Masa złota</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Próba</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Kwota końcowa</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Komentarz</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr><td colSpan={10} className="px-4 py-10 text-center text-gray-400">Brak ekspertyz</td></tr>
              )}
              {filtered.map((a) => (
                <tr key={a.id} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="px-4 py-3 text-gray-600">{fmtDate(a.data)}</td>
                  <td className="px-4 py-3 text-gray-700">{a.wyrob ?? "—"}</td>
                  <td className="px-4 py-3 text-gray-700">{a.kamienCentralnyCt ?? "—"}</td>
                  <td className="px-4 py-3 text-gray-600">{a.parametry ?? "—"}</td>
                  <td className="px-4 py-3 text-gray-600">{a.cut ?? "—"}</td>
                  <td className="px-4 py-3 text-gray-600">{a.masaZlota ? `${a.masaZlota}g` : "—"}</td>
                  <td className="px-4 py-3 text-gray-600">{a.proba ?? "—"}</td>
                  <td className="px-4 py-3 font-semibold text-blue-700">{fmt(a.kwotaFinal)}</td>
                  <td className="px-4 py-3 text-gray-500 text-xs max-w-32 truncate">{a.komentarz ?? "—"}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <button onClick={() => openEdit(a)} className="p-1.5 hover:bg-gray-100 rounded text-gray-500 hover:text-blue-600"><Pencil className="w-3.5 h-3.5" /></button>
                      <button onClick={() => handleDelete(a.id)} className="p-1.5 hover:bg-gray-100 rounded text-gray-500 hover:text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showForm && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-bold text-gray-900">{editing ? "Edytuj ekspertyzę" : "Nowa ekspertyza"}</h2>
              <button onClick={() => setShowForm(false)} className="p-1.5 hover:bg-gray-100 rounded"><X className="w-5 h-5 text-gray-500" /></button>
            </div>

            <div className="grid grid-cols-2 gap-4">
              {(
                [
                  ["wyrob", "Wyrób (pierścionek/naszyjnik/etc)"],
                  ["liczbaKamieni", "Liczba kamieni"],
                  ["kamienCentralnyCt", "Kamień centralny (ct)"],
                  ["kamieniBoczneCtTotal", "Kamienie boczne ct (łącznie)"],
                  ["parametry", "Parametry (G-H/SI1 etc)"],
                  ["cut", "Szlif"],
                  ["fluo", "Fluorescencja"],
                  ["valuePerCtUsd", "Wartość/ct USD (-30% Rap)"],
                  ["kursUsd", "Kurs USD"],
                  ["masaZlota", "Masa złota (g)"],
                  ["proba", "Próba złota (585/750)"],
                  ["cenaZlotaUncja", "Cena złota/uncja USD"],
                  ["kosztPracyJubilerskiej", "Koszt pracy jubilerskiej PLN"],
                  ["marza", "Marża (np. 0.4 = 40%)"],
                  ["kwotaFinal", "Kwota końcowa PLN (auto)"],
                  ["komentarz", "Komentarz"],
                ] as [keyof Appraisal, string][]
              ).map(([key, label]) => (
                <div key={key} className={key === "komentarz" ? "col-span-2" : ""}>
                  <label className="block text-xs font-medium text-gray-600 mb-1">{label}</label>
                  <input
                    type={key === "komentarz" ? "text" : "text"}
                    value={(form[key] as string | number) ?? ""}
                    readOnly={key === "kwotaFinal"}
                    onChange={(e) => handleChange(key, e.target.value)}
                    placeholder={key === "kwotaFinal" ? `${calcTotal(form) ?? "obliczane automatycznie"}` : ""}
                    className={`w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 ${key === "kwotaFinal" ? "bg-gray-50 text-gray-500" : ""}`}
                  />
                </div>
              ))}
            </div>

            {/* Preview calculation */}
            {calcTotal(form) != null && (
              <div className="mt-4 bg-blue-50 rounded-lg p-4 border border-blue-200">
                <p className="text-sm text-blue-700 font-medium">
                  Szacowana wycena: <span className="text-lg font-bold">{fmt(calcTotal(form))}</span>
                </p>
              </div>
            )}

            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setShowForm(false)} className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg">Anuluj</button>
              <button onClick={handleSubmit} disabled={isPending} className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-4 py-2 rounded-lg text-sm font-medium">
                <Check className="w-4 h-4" />{isPending ? "Zapisywanie..." : "Zapisz"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
