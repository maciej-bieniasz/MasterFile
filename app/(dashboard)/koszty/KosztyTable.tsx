"use client";

import { useState, useTransition } from "react";
import { Plus, Search, Pencil, Trash2, X, Check } from "lucide-react";
import type { Expense } from "@/app/generated/prisma/client";

const KATEGORIE = ["IT", "Reklamy", "Sebastian", "Miecio", "Pracownia", "Inne"];

const KAT_COLORS: Record<string, string> = {
  IT: "bg-blue-100 text-blue-700",
  Reklamy: "bg-purple-100 text-purple-700",
  Sebastian: "bg-orange-100 text-orange-700",
  Miecio: "bg-yellow-100 text-yellow-700",
  Pracownia: "bg-green-100 text-green-700",
  Inne: "bg-gray-100 text-gray-700",
};

export default function KosztyTable({ initialData }: { initialData: Expense[] }) {
  const [data, setData] = useState(initialData);
  const [search, setSearch] = useState("");
  const [filterKat, setFilterKat] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [form, setForm] = useState<Partial<Expense>>({});
  const [isPending, startTransition] = useTransition();

  const filtered = data.filter((e) => {
    const matchSearch = [e.nazwa, e.nrFaktury, e.miesiac].join(" ").toLowerCase().includes(search.toLowerCase());
    const matchKat = filterKat ? e.kategoria === filterKat : true;
    return matchSearch && matchKat;
  });

  const totalKwota = filtered.reduce((sum, e) => sum + (e.kwota ?? 0), 0);

  const byKat: Record<string, number> = {};
  filtered.forEach((e) => {
    const k = e.kategoria ?? "Inne";
    byKat[k] = (byKat[k] ?? 0) + (e.kwota ?? 0);
  });

  function openNew() {
    setForm({ miesiac: "", kategoria: "Inne" });
    setEditing(null);
    setShowForm(true);
  }

  function openEdit(e: Expense) {
    setForm({ ...e });
    setEditing(e);
    setShowForm(true);
  }

  function handleChange(key: keyof Expense, val: string) {
    setForm((f) => ({ ...f, [key]: val === "" ? null : val }));
  }

  function handleSubmit() {
    startTransition(async () => {
      const endpoint = editing ? `/api/expenses/${editing.id}` : "/api/expenses";
      const method = editing ? "PUT" : "POST";
      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (!res.ok) return;
      const saved = await res.json();
      if (editing) {
        setData((d) => d.map((e) => (e.id === saved.id ? saved : e)));
      } else {
        setData((d) => [saved, ...d]);
      }
      setShowForm(false);
    });
  }

  function handleDelete(id: string) {
    if (!confirm("Usunąć ten koszt?")) return;
    startTransition(async () => {
      await fetch(`/api/expenses/${id}`, { method: "DELETE" });
      setData((d) => d.filter((e) => e.id !== id));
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
          <h1 className="text-2xl font-bold text-gray-900">Koszty 2026</h1>
          <p className="text-gray-500 text-sm mt-0.5">{data.length} wpisów</p>
        </div>
        <button onClick={openNew} className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors">
          <Plus className="w-4 h-4" /> Nowy koszt
        </button>
      </div>

      {/* Summary by category */}
      <div className="grid grid-cols-3 md:grid-cols-6 gap-3 mb-5">
        {KATEGORIE.map((k) => (
          <button
            key={k}
            onClick={() => setFilterKat(filterKat === k ? "" : k)}
            className={`bg-white rounded-xl border p-3 text-left transition-all ${filterKat === k ? "border-blue-500 ring-2 ring-blue-200" : "border-gray-200 hover:border-gray-300"}`}
          >
            <p className="text-xs text-gray-500">{k}</p>
            <p className="text-sm font-bold text-gray-900 mt-0.5">{fmt(byKat[k] ?? 0)}</p>
          </button>
        ))}
      </div>
      <div className="bg-white rounded-xl border border-gray-200 p-4 mb-5 flex items-center justify-between">
        <span className="text-sm text-gray-600 font-medium">Suma filtrowanych</span>
        <span className="text-lg font-bold text-red-600">{fmt(totalKwota)}</span>
      </div>

      {/* Search */}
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
                <th className="px-4 py-3 font-semibold text-gray-600">Miesiąc</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Data</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Nazwa</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Nr faktury</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Kwota</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Kategoria</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-gray-400">Brak kosztów</td></tr>
              )}
              {filtered.map((expense) => (
                <tr key={expense.id} className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-3 text-gray-600">{expense.miesiac ?? "—"}</td>
                  <td className="px-4 py-3 text-gray-600">{fmtDate(expense.dataZakupu)}</td>
                  <td className="px-4 py-3 font-medium text-gray-900">{expense.nazwa ?? "—"}</td>
                  <td className="px-4 py-3 text-gray-600 text-xs">{expense.nrFaktury ?? "—"}</td>
                  <td className={`px-4 py-3 font-medium ${(expense.kwota ?? 0) < 0 ? "text-red-600" : "text-gray-900"}`}>
                    {fmt(expense.kwota)}
                  </td>
                  <td className="px-4 py-3">
                    {expense.kategoria && (
                      <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${KAT_COLORS[expense.kategoria] ?? "bg-gray-100 text-gray-700"}`}>
                        {expense.kategoria}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <button onClick={() => openEdit(expense)} className="p-1.5 hover:bg-gray-100 rounded text-gray-500 hover:text-blue-600"><Pencil className="w-3.5 h-3.5" /></button>
                      <button onClick={() => handleDelete(expense.id)} className="p-1.5 hover:bg-gray-100 rounded text-gray-500 hover:text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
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
          <div className="bg-white rounded-2xl w-full max-w-lg p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-bold text-gray-900">{editing ? "Edytuj koszt" : "Nowy koszt"}</h2>
              <button onClick={() => setShowForm(false)} className="p-1.5 hover:bg-gray-100 rounded"><X className="w-5 h-5 text-gray-500" /></button>
            </div>
            <div className="grid grid-cols-2 gap-4">
              {(
                [
                  ["miesiac", "Miesiąc"],
                  ["nrFaktury", "Nr faktury"],
                  ["nazwa", "Nazwa"],
                  ["kwota", "Kwota PLN"],
                ] as [keyof Expense, string][]
              ).map(([key, label]) => (
                <div key={key} className={key === "nazwa" ? "col-span-2" : ""}>
                  <label className="block text-xs font-medium text-gray-600 mb-1">{label}</label>
                  <input type="text" value={(form[key] as string | number) ?? ""}
                    onChange={(e) => handleChange(key, e.target.value)}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
              ))}
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Kategoria</label>
                <select value={form.kategoria ?? "Inne"} onChange={(e) => handleChange("kategoria", e.target.value)}
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                  {KATEGORIE.map((k) => <option key={k}>{k}</option>)}
                </select>
              </div>
            </div>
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
