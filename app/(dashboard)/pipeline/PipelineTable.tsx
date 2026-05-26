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
  klient: "", email: "", telefon: "", projekt: "", katalogDriveNr: "",
  numerZlecenia: "", dataZlecenia: null, priorytet: "", zlotoPr: "",
  proba: null, kamienCentralny: "", kamieniBoczne: "", oprawa: "",
  lapki: null, rozmiar: "", rozmiarKamienia: "", referenceImage: "",
  uwagi: "", certyfikat: "", terminRealizacji: null, status: "w toku",
  kamienCentralny2: null, kamieniBoczne2: null, kosztKamCentralny: null,
  kosztKamBocznych: null, kosztZlota: null, kosztProjekt: null,
  kosztOprawa: null, totalKosztNetto: null, fakturaNettoklient: null,
  zyskNetto: null, faktura: "", dataRealizacji: null, masaOdlewu: null,
  masaPrzedOprawa: null, ubytek: null, masaWyrobu: null, uwagi2: "",
};

type FormData = Omit<PipelineOrder, "id" | "createdAt" | "updatedAt">;

const fmtDate = (d: Date | null) => d ? new Date(d).toLocaleDateString("pl-PL") : "—";
const fmtNum = (n: number | null) => n != null ? n.toLocaleString("pl-PL") : "—";
const fmtMoney = (n: number | null) => n != null ? `${n.toLocaleString("pl-PL")} zł` : "—";
const str = (v: string | null | undefined) => v ?? "—";

const COLUMNS = [
  { key: "klient", label: "Klient", minW: "min-w-[120px]" },
  { key: "email", label: "Email", minW: "min-w-[160px]" },
  { key: "telefon", label: "Telefon", minW: "min-w-[120px]" },
  { key: "projekt", label: "Projekt", minW: "min-w-[180px]" },
  { key: "katalogDriveNr", label: "Katalog #", minW: "min-w-[100px]" },
  { key: "numerZlecenia", label: "Nr zlecenia", minW: "min-w-[110px]" },
  { key: "dataZlecenia", label: "Data zlecenia", minW: "min-w-[120px]" },
  { key: "priorytet", label: "Priorytet", minW: "min-w-[90px]" },
  { key: "zlotoPr", label: "Złoto pr.", minW: "min-w-[90px]" },
  { key: "proba", label: "Próba", minW: "min-w-[70px]" },
  { key: "kamienCentralny", label: "Kamień centralny", minW: "min-w-[160px]" },
  { key: "kamieniBoczne", label: "Kamienie boczne", minW: "min-w-[150px]" },
  { key: "oprawa", label: "Oprawa", minW: "min-w-[90px]" },
  { key: "lapki", label: "Łapki", minW: "min-w-[70px]" },
  { key: "rozmiar", label: "Rozmiar", minW: "min-w-[80px]" },
  { key: "rozmiarKamienia", label: "Rozm. kamienia", minW: "min-w-[130px]" },
  { key: "certyfikat", label: "Certyfikat", minW: "min-w-[120px]" },
  { key: "status", label: "Status", minW: "min-w-[100px]" },
  { key: "terminRealizacji", label: "Termin", minW: "min-w-[110px]" },
  { key: "kamienCentralny2", label: "Kamień centr. 2", minW: "min-w-[150px]" },
  { key: "kamieniBoczne2", label: "Kamienie bocz. 2", minW: "min-w-[150px]" },
  { key: "kosztKamCentralny", label: "Koszt kam. centr.", minW: "min-w-[140px]" },
  { key: "kosztKamBocznych", label: "Koszt kam. bocz.", minW: "min-w-[140px]" },
  { key: "kosztZlota", label: "Koszt złota", minW: "min-w-[110px]" },
  { key: "kosztProjekt", label: "Koszt projekt", minW: "min-w-[120px]" },
  { key: "kosztOprawa", label: "Koszt oprawa", minW: "min-w-[120px]" },
  { key: "totalKosztNetto", label: "Total koszt netto", minW: "min-w-[140px]" },
  { key: "fakturaNettoklient", label: "Faktura netto klient", minW: "min-w-[160px]" },
  { key: "zyskNetto", label: "Zysk netto", minW: "min-w-[110px]" },
  { key: "faktura", label: "Faktura", minW: "min-w-[100px]" },
  { key: "dataRealizacji", label: "Data realizacji", minW: "min-w-[130px]" },
  { key: "masaOdlewu", label: "Masa odlewu (g)", minW: "min-w-[130px]" },
  { key: "masaPrzedOprawa", label: "Masa przed opr. (g)", minW: "min-w-[150px]" },
  { key: "ubytek", label: "Ubytek", minW: "min-w-[80px]" },
  { key: "masaWyrobu", label: "Masa wyrobu (g)", minW: "min-w-[130px]" },
  { key: "uwagi", label: "Uwagi", minW: "min-w-[180px]" },
  { key: "uwagi2", label: "Uwagi 2", minW: "min-w-[180px]" },
];

function renderCell(order: PipelineOrder, key: string) {
  const v = (order as Record<string, unknown>)[key];
  if (key === "status") {
    return v ? (
      <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${STATUS_COLORS[v as string] ?? "bg-gray-100 text-gray-700"}`}>
        {v as string}
      </span>
    ) : "—";
  }
  if (["dataZlecenia", "terminRealizacji", "dataRealizacji"].includes(key)) {
    return fmtDate(v as Date | null);
  }
  if (["kosztKamCentralny", "kosztKamBocznych", "kosztZlota", "kosztProjekt", "kosztOprawa", "totalKosztNetto", "fakturaNettoklient", "zyskNetto"].includes(key)) {
    const isProfit = key === "zyskNetto";
    const num = v as number | null;
    return (
      <span className={isProfit && num != null ? (num >= 0 ? "text-green-600 font-medium" : "text-red-600 font-medium") : ""}>
        {fmtMoney(num)}
      </span>
    );
  }
  if (["proba", "lapki", "masaOdlewu", "masaPrzedOprawa", "ubytek", "masaWyrobu"].includes(key)) {
    return fmtNum(v as number | null);
  }
  return str(v as string | null | undefined);
}

const FORM_FIELDS: { key: keyof FormData; label: string; type?: string; options?: string[]; span?: boolean }[] = [
  { key: "klient", label: "Klient" },
  { key: "email", label: "Email", type: "email" },
  { key: "telefon", label: "Telefon" },
  { key: "projekt", label: "Projekt", span: true },
  { key: "numerZlecenia", label: "Numer zlecenia" },
  { key: "katalogDriveNr", label: "Katalog Drive #" },
  { key: "dataZlecenia", label: "Data zlecenia", type: "date" },
  { key: "priorytet", label: "Priorytet", options: ["", "wysoki", "normalny", "niski"] },
  { key: "zlotoPr", label: "Złoto pr. (kolor)" },
  { key: "proba", label: "Próba (585/750)" },
  { key: "kamienCentralny", label: "Kamień centralny", span: true },
  { key: "kamieniBoczne", label: "Kamienie boczne", span: true },
  { key: "oprawa", label: "Oprawa" },
  { key: "lapki", label: "Łapki" },
  { key: "rozmiar", label: "Rozmiar" },
  { key: "rozmiarKamienia", label: "Rozmiar kamienia" },
  { key: "certyfikat", label: "Certyfikat" },
  { key: "status", label: "Status", options: ["w toku", "zrealizowane", "wstrzymane", "anulowane"] },
  { key: "terminRealizacji", label: "Termin realizacji", type: "date" },
  { key: "kamienCentralny2", label: "Kamień centralny 2", span: true },
  { key: "kamieniBoczne2", label: "Kamienie boczne 2", span: true },
  { key: "kosztKamCentralny", label: "Koszt kam. centralnego (PLN)" },
  { key: "kosztKamBocznych", label: "Koszt kam. bocznych (PLN)" },
  { key: "kosztZlota", label: "Koszt złota (PLN)" },
  { key: "kosztProjekt", label: "Koszt projekt (PLN)" },
  { key: "kosztOprawa", label: "Koszt oprawa (PLN)" },
  { key: "totalKosztNetto", label: "Total koszt netto (PLN)" },
  { key: "fakturaNettoklient", label: "Faktura netto klient (PLN)" },
  { key: "zyskNetto", label: "Zysk netto (PLN)" },
  { key: "faktura", label: "Faktura" },
  { key: "dataRealizacji", label: "Data realizacji", type: "date" },
  { key: "masaOdlewu", label: "Masa odlewu (g)" },
  { key: "masaPrzedOprawa", label: "Masa przed oprawą (g)" },
  { key: "ubytek", label: "Ubytek" },
  { key: "masaWyrobu", label: "Masa wyrobu (g)" },
  { key: "uwagi", label: "Uwagi", type: "textarea", span: true },
  { key: "uwagi2", label: "Uwagi 2", type: "textarea", span: true },
];

export default function PipelineTable({ initialData }: { initialData: PipelineOrder[] }) {
  const [data, setData] = useState(initialData);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<PipelineOrder | null>(null);
  const [form, setForm] = useState<FormData>(EMPTY);
  const [isPending, startTransition] = useTransition();

  const filtered = data.filter((o) =>
    [o.klient, o.projekt, o.status, o.certyfikat, o.kamienCentralny, o.numerZlecenia]
      .join(" ").toLowerCase().includes(search.toLowerCase())
  );

  function openNew() { setForm(EMPTY); setEditing(null); setShowForm(true); }
  function openEdit(order: PipelineOrder) { setForm({ ...order } as FormData); setEditing(order); setShowForm(true); }

  function handleChange(key: keyof FormData, val: string) {
    setForm((f) => ({ ...f, [key]: val === "" ? null : val }));
  }

  function handleSubmit() {
    startTransition(async () => {
      const endpoint = editing ? `/api/pipeline/${editing.id}` : "/api/pipeline";
      const method = editing ? "PUT" : "POST";
      const res = await fetch(endpoint, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      if (!res.ok) return;
      const saved = await res.json();
      setData((d) => editing ? d.map((o) => (o.id === saved.id ? saved : o)) : [saved, ...d]);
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

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Pipeline</h1>
          <p className="text-gray-500 text-sm mt-0.5">{data.length} zleceń łącznie</p>
        </div>
        <button
          onClick={openNew}
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
        >
          <Plus className="w-4 h-4" /> Nowe zlecenie
        </button>
      </div>

      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input
          type="text"
          placeholder="Szukaj po kliencie, projekcie, statusie, nr zlecenia..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
        />
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="text-sm border-collapse" style={{ minWidth: "max-content" }}>
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200 text-left">
                {COLUMNS.map((col) => (
                  <th key={col.key} className={`px-3 py-3 font-semibold text-gray-600 whitespace-nowrap ${col.minW}`}>
                    {col.label}
                  </th>
                ))}
                <th className="px-3 py-3 font-semibold text-gray-600 sticky right-0 bg-gray-50 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.08)]"></th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={COLUMNS.length + 1} className="px-4 py-10 text-center text-gray-400">Brak zleceń</td>
                </tr>
              )}
              {filtered.map((order) => (
                <tr key={order.id} className="border-b border-gray-100 hover:bg-blue-50/40 transition-colors">
                  {COLUMNS.map((col) => (
                    <td key={col.key} className={`px-3 py-2.5 text-gray-700 whitespace-nowrap ${col.minW}`}>
                      {renderCell(order, col.key)}
                    </td>
                  ))}
                  <td className="px-3 py-2.5 sticky right-0 bg-white hover:bg-blue-50/40 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.08)]">
                    <div className="flex items-center gap-1">
                      <button onClick={() => openEdit(order)} className="p-1.5 hover:bg-gray-100 rounded text-gray-400 hover:text-blue-600">
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => handleDelete(order.id)} className="p-1.5 hover:bg-gray-100 rounded text-gray-400 hover:text-red-600">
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

      {showForm && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-bold text-gray-900">
                {editing ? "Edytuj zlecenie" : "Nowe zlecenie"}
              </h2>
              <button onClick={() => setShowForm(false)} className="p-1.5 hover:bg-gray-100 rounded">
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {FORM_FIELDS.map(({ key, label, type, options, span }) => {
                const val = (form[key] as string | number | null) ?? "";
                const dateVal = type === "date" && val ? new Date(val as string).toISOString().split("T")[0] : val;
                return (
                  <div key={key} className={span ? "col-span-2" : ""}>
                    <label className="block text-xs font-medium text-gray-600 mb-1">{label}</label>
                    {options ? (
                      <select
                        value={val as string}
                        onChange={(e) => handleChange(key, e.target.value)}
                        className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        {options.map((o) => <option key={o} value={o}>{o || "—"}</option>)}
                      </select>
                    ) : type === "textarea" ? (
                      <textarea
                        value={val as string}
                        onChange={(e) => handleChange(key, e.target.value)}
                        rows={2}
                        className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    ) : (
                      <input
                        type={type ?? "text"}
                        value={type === "date" ? dateVal : val}
                        onChange={(e) => handleChange(key, e.target.value)}
                        className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setShowForm(false)} className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg">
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
