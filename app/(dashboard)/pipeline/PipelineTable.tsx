"use client";

import { useState, useTransition } from "react";
import { Plus, Search, Pencil, Trash2, X, Check } from "lucide-react";
import type { PipelineOrder } from "@/app/generated/prisma/client";

const STATUS_COLORS: Record<string, string> = {
  zrealizowane: "bg-green-100 text-green-700",
  "w toku": "bg-blue-100 text-blue-700",
  wstrzymane: "bg-yellow-100 text-yellow-700",
  anulowane: "bg-red-100 text-red-700",
};

const EMPTY: Omit<PipelineOrder, "id" | "createdAt" | "updatedAt"> = {
  klient: "",
  email: "",
  telefon: "",
  projekt: "",
  katalogDriveNr: "",
  numerZlecenia: "",
  dataZlecenia: null,
  priorytet: "",
  zlotoPr: "",
  proba: null,
  kamienCentralny: "",
  kamieniBoczne: "",
  oprawa: "",
  lapki: null,
  rozmiar: "",
  rozmiarKamienia: "",
  referenceImage: "",
  uwagi: "",
  certyfikat: "",
  terminRealizacji: null,
  status: "w toku",
  kamienCentralny2: null,
  kamieniBoczne2: null,
  kosztKamCentralny: null,
  kosztKamBocznych: null,
  kosztZlota: null,
  kosztProjekt: null,
  kosztOprawa: null,
  totalKosztNetto: null,
  fakturaNettoklient: null,
  zyskNetto: null,
  faktura: "",
  dataRealizacji: null,
  masaOdlewu: null,
  masaPrzedOprawa: null,
  ubytek: null,
  masaWyrobu: null,
  uwagi2: "",
};

type FormData = Omit<PipelineOrder, "id" | "createdAt" | "updatedAt">;

export default function PipelineTable({ initialData }: { initialData: PipelineOrder[] }) {
  const [data, setData] = useState(initialData);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<PipelineOrder | null>(null);
  const [form, setForm] = useState<FormData>(EMPTY);
  const [isPending, startTransition] = useTransition();

  const filtered = data.filter((o) =>
    [o.klient, o.projekt, o.status, o.certyfikat, o.kamienCentralny]
      .join(" ")
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  function openNew() {
    setForm(EMPTY);
    setEditing(null);
    setShowForm(true);
  }

  function openEdit(order: PipelineOrder) {
    setForm({ ...order } as FormData);
    setEditing(order);
    setShowForm(true);
  }

  function handleChange(key: keyof FormData, val: string) {
    setForm((f) => ({ ...f, [key]: val === "" ? null : val }));
  }

  function handleSubmit() {
    startTransition(async () => {
      const endpoint = editing ? `/api/pipeline/${editing.id}` : "/api/pipeline";
      const method = editing ? "PUT" : "POST";
      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (!res.ok) return;
      const saved = await res.json();
      if (editing) {
        setData((d) => d.map((o) => (o.id === saved.id ? saved : o)));
      } else {
        setData((d) => [saved, ...d]);
      }
      setShowForm(false);
    });
  }

  function handleDelete(id: string) {
    if (!confirm("Usunąć to zlecenie?")) return;
    startTransition(async () => {
      await fetch(`/api/pipeline/${id}`, { method: "DELETE" });
      setData((d) => d.filter((o) => o.id !== id));
    });
  }

  const fmtDate = (d: Date | null) =>
    d ? new Date(d).toLocaleDateString("pl-PL") : "—";
  const fmtMoney = (n: number | null) =>
    n != null ? `${n.toLocaleString("pl-PL")} zł` : "—";

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Pipeline</h1>
          <p className="text-gray-500 text-sm mt-0.5">{data.length} zleceń łącznie</p>
        </div>
        <button
          onClick={openNew}
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
        >
          <Plus className="w-4 h-4" />
          Nowe zlecenie
        </button>
      </div>

      {/* Search */}
      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input
          type="text"
          placeholder="Szukaj po kliencie, projekcie, statusie, certyfikacie..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
        />
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200 text-left">
                <th className="px-4 py-3 font-semibold text-gray-600">Klient</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Projekt</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Data zlecenia</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Kamień</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Certyfikat</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Termin</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Status</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Koszt netto</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Zysk</th>
                <th className="px-4 py-3 font-semibold text-gray-600"></th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-gray-400">
                    Brak zleceń
                  </td>
                </tr>
              )}
              {filtered.map((order) => (
                <tr key={order.id} className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-3 font-medium text-gray-900">{order.klient ?? "—"}</td>
                  <td className="px-4 py-3 text-gray-700 max-w-48 truncate">{order.projekt ?? "—"}</td>
                  <td className="px-4 py-3 text-gray-600">{fmtDate(order.dataZlecenia)}</td>
                  <td className="px-4 py-3 text-gray-700">{order.kamienCentralny ?? "—"}</td>
                  <td className="px-4 py-3 text-gray-600 text-xs">{order.certyfikat ?? "—"}</td>
                  <td className="px-4 py-3 text-gray-600">{fmtDate(order.terminRealizacji)}</td>
                  <td className="px-4 py-3">
                    {order.status ? (
                      <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_COLORS[order.status] ?? "bg-gray-100 text-gray-700"}`}>
                        {order.status}
                      </span>
                    ) : "—"}
                  </td>
                  <td className="px-4 py-3 text-gray-700">{fmtMoney(order.totalKosztNetto)}</td>
                  <td className={`px-4 py-3 font-medium ${(order.zyskNetto ?? 0) >= 0 ? "text-green-600" : "text-red-600"}`}>
                    {fmtMoney(order.zyskNetto)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <button onClick={() => openEdit(order)} className="p-1.5 hover:bg-gray-100 rounded text-gray-500 hover:text-blue-600">
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => handleDelete(order.id)} className="p-1.5 hover:bg-gray-100 rounded text-gray-500 hover:text-red-600">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal form */}
      {showForm && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-bold text-gray-900">
                {editing ? "Edytuj zlecenie" : "Nowe zlecenie"}
              </h2>
              <button onClick={() => setShowForm(false)} className="p-1.5 hover:bg-gray-100 rounded">
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4">
              {(
                [
                  ["klient", "Klient"],
                  ["email", "Email"],
                  ["telefon", "Telefon"],
                  ["projekt", "Projekt"],
                  ["numerZlecenia", "Numer zlecenia"],
                  ["zlotoPr", "Kolor złota"],
                  ["proba", "Próba (585/750)"],
                  ["kamienCentralny", "Kamień centralny"],
                  ["kamieniBoczne", "Kamienie boczne"],
                  ["oprawa", "Oprawa"],
                  ["certyfikat", "Certyfikat"],
                  ["status", "Status"],
                  ["totalKosztNetto", "Koszt netto (PLN)"],
                  ["fakturaNettoklient", "Faktura netto klient"],
                  ["zyskNetto", "Zysk netto"],
                  ["uwagi", "Uwagi"],
                ] as [keyof FormData, string][]
              ).map(([key, label]) => (
                <div key={key} className={key === "uwagi" ? "col-span-2" : ""}>
                  <label className="block text-xs font-medium text-gray-600 mb-1">{label}</label>
                  {key === "status" ? (
                    <select
                      value={(form[key] as string) ?? ""}
                      onChange={(e) => handleChange(key, e.target.value)}
                      className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="w toku">w toku</option>
                      <option value="zrealizowane">zrealizowane</option>
                      <option value="wstrzymane">wstrzymane</option>
                      <option value="anulowane">anulowane</option>
                    </select>
                  ) : key === "uwagi" ? (
                    <textarea
                      value={(form[key] as string) ?? ""}
                      onChange={(e) => handleChange(key, e.target.value)}
                      rows={3}
                      className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  ) : (
                    <input
                      type="text"
                      value={(form[key] as string | number) ?? ""}
                      onChange={(e) => handleChange(key, e.target.value)}
                      className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  )}
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={() => setShowForm(false)}
                className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg"
              >
                Anuluj
              </button>
              <button
                onClick={handleSubmit}
                disabled={isPending}
                className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-4 py-2 rounded-lg text-sm font-medium"
              >
                <Check className="w-4 h-4" />
                {isPending ? "Zapisywanie..." : "Zapisz"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
