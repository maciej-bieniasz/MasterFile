"use client";

import { useState, useTransition } from "react";
import { Plus, Search, Pencil, Trash2, X, Check } from "lucide-react";
import type { DiamondPrice } from "@/app/generated/prisma/client";

export default function CenyTable({ initialData }: { initialData: DiamondPrice[] }) {
  const [data, setData] = useState(initialData);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<DiamondPrice | null>(null);
  const [form, setForm] = useState<Partial<DiamondPrice>>({});
  const [isPending, startTransition] = useTransition();

  const filtered = data.filter((d) =>
    [d.dealer, d.shape, d.color, d.clarity, d.cut, d.cert, d.comment]
      .join(" ").toLowerCase().includes(search.toLowerCase())
  );

  function openNew() {
    setForm({ cut: "Excellent", polish: "Excellent", symmetry: "Excellent" });
    setEditing(null);
    setShowForm(true);
  }

  function openEdit(d: DiamondPrice) {
    setForm({ ...d });
    setEditing(d);
    setShowForm(true);
  }

  function handleChange(key: keyof DiamondPrice, val: string) {
    setForm((f) => ({ ...f, [key]: val === "" ? null : val }));
  }

  function handleSubmit() {
    startTransition(async () => {
      const endpoint = editing ? `/api/diamonds/${editing.id}` : "/api/diamonds";
      const method = editing ? "PUT" : "POST";
      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (!res.ok) return;
      const saved = await res.json();
      if (editing) {
        setData((d) => d.map((x) => (x.id === saved.id ? saved : x)));
      } else {
        setData((d) => [saved, ...d]);
      }
      setShowForm(false);
    });
  }

  function handleDelete(id: string) {
    if (!confirm("Usunąć tę cenę?")) return;
    startTransition(async () => {
      await fetch(`/api/diamonds/${id}`, { method: "DELETE" });
      setData((d) => d.filter((x) => x.id !== id));
    });
  }

  const fmt = (n: number | null) =>
    n != null ? `$${n.toLocaleString("en-US")}` : "—";

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Ceny diamentów</h1>
          <p className="text-gray-500 text-sm mt-0.5">{data.length} pozycji</p>
        </div>
        <button onClick={openNew} className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors">
          <Plus className="w-4 h-4" /> Dodaj cenę
        </button>
      </div>

      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input type="text" placeholder="Szukaj po dealerze, kształcie, kolorze, certyfikacie..." value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white" />
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200 text-left">
                <th className="px-4 py-3 font-semibold text-gray-600">Dealer</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Kształt</th>
                <th className="px-4 py-3 font-semibold text-gray-600">ct</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Kolor</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Czystość</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Szlif</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Cert</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Fluo</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Cena USD</th>
                <th className="px-4 py-3 font-semibold text-gray-600">USD/ct</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Komentarz</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr><td colSpan={12} className="px-4 py-10 text-center text-gray-400">Brak cen</td></tr>
              )}
              {filtered.map((d) => (
                <tr key={d.id} className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-3 font-medium text-gray-900">{d.dealer ?? "—"}</td>
                  <td className="px-4 py-3 text-gray-600">{d.shape ?? "—"}</td>
                  <td className="px-4 py-3 text-gray-700 font-medium">{d.carat ?? "—"}</td>
                  <td className="px-4 py-3 text-gray-600">{d.color ?? "—"}</td>
                  <td className="px-4 py-3 text-gray-600">{d.clarity ?? "—"}</td>
                  <td className="px-4 py-3 text-gray-600">{d.cut ?? "—"}</td>
                  <td className="px-4 py-3 text-gray-600 text-xs">{d.cert ?? "—"}</td>
                  <td className="px-4 py-3 text-gray-600">{d.fluo ?? "—"}</td>
                  <td className="px-4 py-3 font-semibold text-gray-900">{fmt(d.price)}</td>
                  <td className="px-4 py-3 text-gray-600">{fmt(d.avgPricePerCt)}</td>
                  <td className="px-4 py-3 text-gray-500 text-xs max-w-32 truncate">{d.comment ?? "—"}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <button onClick={() => openEdit(d)} className="p-1.5 hover:bg-gray-100 rounded text-gray-500 hover:text-blue-600"><Pencil className="w-3.5 h-3.5" /></button>
                      <button onClick={() => handleDelete(d.id)} className="p-1.5 hover:bg-gray-100 rounded text-gray-500 hover:text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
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
          <div className="bg-white rounded-2xl w-full max-w-xl p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-bold text-gray-900">{editing ? "Edytuj" : "Nowa cena"}</h2>
              <button onClick={() => setShowForm(false)} className="p-1.5 hover:bg-gray-100 rounded"><X className="w-5 h-5 text-gray-500" /></button>
            </div>
            <div className="grid grid-cols-2 gap-4">
              {(
                [
                  ["dealer", "Dealer"],
                  ["shape", "Kształt (round/oval/etc)"],
                  ["carat", "Karaty (ct)"],
                  ["color", "Kolor (D-Z)"],
                  ["clarity", "Czystość (IF-I3)"],
                  ["cut", "Szlif"],
                  ["polish", "Połysk"],
                  ["symmetry", "Symetria"],
                  ["cert", "Certyfikat (GIA/IGI)"],
                  ["fluo", "Fluorescencja"],
                  ["culet", "Culet"],
                  ["price", "Cena USD"],
                  ["comment", "Komentarz"],
                ] as [keyof DiamondPrice, string][]
              ).map(([key, label]) => (
                <div key={key} className={key === "comment" ? "col-span-2" : ""}>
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
