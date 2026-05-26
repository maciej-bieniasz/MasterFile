"use client";

import { useState, useTransition } from "react";
import { Plus, Search, Pencil, Trash2, X, Check } from "lucide-react";
import type { Sale } from "@/app/generated/prisma/client";

const STATUS_COLORS: Record<string, string> = {
  zrealizowane: "bg-green-100 text-green-700",
  "w toku": "bg-blue-100 text-blue-700",
  anulowane: "bg-red-100 text-red-700",
};

const PAYMENT_COLORS: Record<string, string> = {
  zapłacone: "bg-green-100 text-green-700",
  niezapłacone: "bg-red-100 text-red-700",
  częściowo: "bg-yellow-100 text-yellow-700",
};

export default function SalesTable({ initialData }: { initialData: Sale[] }) {
  const [data, setData] = useState(initialData);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Sale | null>(null);
  const [form, setForm] = useState<Partial<Sale>>({});
  const [isPending, startTransition] = useTransition();

  const filtered = data.filter((s) =>
    [s.przedmiotZamowienia, s.dostawca, s.odbiorca, s.certyfikat, s.miesiac]
      .join(" ")
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const totalRevenue = filtered.reduce((sum, s) => sum + (s.przychodNetto ?? 0), 0);
  const totalProfit = filtered.reduce((sum, s) => sum + (s.zysk ?? 0), 0);
  const totalCost = filtered.reduce((sum, s) => sum + (s.kosztPln ?? 0), 0);

  function openNew() {
    setForm({ statusPlatnosci: "niezapłacone", statusZamowienia: "w toku" });
    setEditing(null);
    setShowForm(true);
  }

  function openEdit(sale: Sale) {
    setForm({ ...sale });
    setEditing(sale);
    setShowForm(true);
  }

  function handleChange(key: keyof Sale, val: string) {
    setForm((f) => ({ ...f, [key]: val === "" ? null : val }));
  }

  function handleSubmit() {
    startTransition(async () => {
      const endpoint = editing ? `/api/sales/${editing.id}` : "/api/sales";
      const method = editing ? "PUT" : "POST";
      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (!res.ok) return;
      const saved = await res.json();
      if (editing) {
        setData((d) => d.map((s) => (s.id === saved.id ? saved : s)));
      } else {
        setData((d) => [saved, ...d]);
      }
      setShowForm(false);
    });
  }

  function handleDelete(id: string) {
    if (!confirm("Usunąć tę transakcję?")) return;
    startTransition(async () => {
      await fetch(`/api/sales/${id}`, { method: "DELETE" });
      setData((d) => d.filter((s) => s.id !== id));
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
          <h1 className="text-2xl font-bold text-gray-900">Sprzedaż 2026</h1>
          <p className="text-gray-500 text-sm mt-0.5">{data.length} transakcji</p>
        </div>
        <button onClick={openNew} className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors">
          <Plus className="w-4 h-4" /> Nowa sprzedaż
        </button>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-3 gap-4 mb-5">
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <p className="text-xs text-gray-500">Przychód netto</p>
          <p className="text-xl font-bold text-gray-900 mt-0.5">{fmt(totalRevenue)}</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <p className="text-xs text-gray-500">Koszt zakupu</p>
          <p className="text-xl font-bold text-gray-900 mt-0.5">{fmt(totalCost)}</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <p className="text-xs text-gray-500">Zysk</p>
          <p className={`text-xl font-bold mt-0.5 ${totalProfit >= 0 ? "text-green-600" : "text-red-600"}`}>{fmt(totalProfit)}</p>
        </div>
      </div>

      {/* Search */}
      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input type="text" placeholder="Szukaj..." value={search} onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white" />
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200 text-left">
                <th className="px-4 py-3 font-semibold text-gray-600">Miesiąc</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Data</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Przedmiot</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Dostawca</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Odbiorca</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Certyfikat</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Koszt PLN</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Przychód</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Zysk</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Płatność</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Status</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr><td colSpan={12} className="px-4 py-10 text-center text-gray-400">Brak transakcji</td></tr>
              )}
              {filtered.map((sale) => (
                <tr key={sale.id} className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-3 text-gray-600">{sale.miesiac ?? "—"}</td>
                  <td className="px-4 py-3 text-gray-600">{fmtDate(sale.dataZamowienia)}</td>
                  <td className="px-4 py-3 text-gray-700 max-w-48 truncate">{sale.przedmiotZamowienia ?? "—"}</td>
                  <td className="px-4 py-3 text-gray-600">{sale.dostawca ?? "—"}</td>
                  <td className="px-4 py-3 text-gray-600">{sale.odbiorca ?? "—"}</td>
                  <td className="px-4 py-3 text-gray-600 text-xs">{sale.certyfikat ?? "—"}</td>
                  <td className="px-4 py-3 text-gray-700">{fmt(sale.kosztPln)}</td>
                  <td className="px-4 py-3 text-gray-700">{fmt(sale.przychodNetto)}</td>
                  <td className={`px-4 py-3 font-medium ${(sale.zysk ?? 0) >= 0 ? "text-green-600" : "text-red-600"}`}>{fmt(sale.zysk)}</td>
                  <td className="px-4 py-3">
                    {sale.statusPlatnosci && (
                      <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${PAYMENT_COLORS[sale.statusPlatnosci] ?? "bg-gray-100 text-gray-700"}`}>
                        {sale.statusPlatnosci}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {sale.statusZamowienia && (
                      <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_COLORS[sale.statusZamowienia] ?? "bg-gray-100 text-gray-700"}`}>
                        {sale.statusZamowienia}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <button onClick={() => openEdit(sale)} className="p-1.5 hover:bg-gray-100 rounded text-gray-500 hover:text-blue-600"><Pencil className="w-3.5 h-3.5" /></button>
                      <button onClick={() => handleDelete(sale.id)} className="p-1.5 hover:bg-gray-100 rounded text-gray-500 hover:text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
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
              <h2 className="text-lg font-bold text-gray-900">{editing ? "Edytuj sprzedaż" : "Nowa sprzedaż"}</h2>
              <button onClick={() => setShowForm(false)} className="p-1.5 hover:bg-gray-100 rounded"><X className="w-5 h-5 text-gray-500" /></button>
            </div>
            <div className="grid grid-cols-2 gap-4">
              {(
                [
                  ["miesiac", "Miesiąc"],
                  ["dostawca", "Dostawca"],
                  ["przedmiotZamowienia", "Przedmiot zamówienia"],
                  ["certyfikat", "Certyfikat"],
                  ["odbiorca", "Odbiorca"],
                  ["nrZamowienia", "Nr zamówienia"],
                  ["kosztEur", "Koszt EUR"],
                  ["przychodNetto", "Przychód netto PLN"],
                  ["statusPlatnosci", "Status płatności"],
                  ["statusZamowienia", "Status zamówienia"],
                  ["proforma", "Proforma"],
                  ["faktura", "Faktura"],
                  ["komentarz", "Komentarz"],
                ] as [keyof Sale, string][]
              ).map(([key, label]) => (
                <div key={key} className={key === "komentarz" || key === "przedmiotZamowienia" ? "col-span-2" : ""}>
                  <label className="block text-xs font-medium text-gray-600 mb-1">{label}</label>
                  <input type="text" value={(form[key] as string | number) ?? ""}
                    onChange={(e) => handleChange(key, e.target.value)}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
              ))}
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
