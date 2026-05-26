"use client";

import { useState } from "react";
import { Package, Diamond } from "lucide-react";
import type { StockItem, JewelryItem } from "@/app/generated/prisma/client";

type Tab = "diamenty" | "bizuteria";

export default function MagazynTable({
  stockData,
  jewelryData,
}: {
  stockData: StockItem[];
  jewelryData: JewelryItem[];
}) {
  const [tab, setTab] = useState<Tab>("diamenty");

  const fmt = (n: number | null) =>
    n != null ? `${n.toLocaleString("pl-PL")} zł` : "—";
  const fmtDate = (d: Date | null) =>
    d ? new Date(d).toLocaleDateString("pl-PL") : "—";

  const totalStockValue = stockData.reduce((s, x) => s + (x.kosztPln ?? 0), 0);
  const totalJewelryValue = jewelryData.reduce(
    (s, x) => s + (x.cenaSprzedazyBruttoNew ?? x.cenaSprzedazyBruttoOld ?? 0),
    0
  );

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Magazyn</h1>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 gap-4 mb-6">
        <div className="bg-white rounded-xl border border-gray-200 p-5 flex items-center gap-4">
          <div className="bg-cyan-50 p-3 rounded-lg">
            <Diamond className="w-5 h-5 text-cyan-600" />
          </div>
          <div>
            <p className="text-xs text-gray-500">Stan diamentów</p>
            <p className="text-xl font-bold text-gray-900">{stockData.length} szt.</p>
            <p className="text-sm text-gray-500">{fmt(totalStockValue)}</p>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-5 flex items-center gap-4">
          <div className="bg-purple-50 p-3 rounded-lg">
            <Package className="w-5 h-5 text-purple-600" />
          </div>
          <div>
            <p className="text-xs text-gray-500">Biżuteria na sprzedaż</p>
            <p className="text-xl font-bold text-gray-900">{jewelryData.length} szt.</p>
            <p className="text-sm text-gray-500">{fmt(totalJewelryValue)}</p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 mb-4">
        {(["diamenty", "bizuteria"] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              tab === t
                ? "bg-blue-600 text-white"
                : "bg-white border border-gray-200 text-gray-600 hover:bg-gray-50"
            }`}
          >
            {t === "diamenty" ? "Diamenty / kamienie" : "Biżuteria na sprzedaż"}
          </button>
        ))}
      </div>

      {tab === "diamenty" && (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200 text-left">
                  <th className="px-4 py-3 font-semibold text-gray-600">Miesiąc</th>
                  <th className="px-4 py-3 font-semibold text-gray-600">Data</th>
                  <th className="px-4 py-3 font-semibold text-gray-600">Przedmiot</th>
                  <th className="px-4 py-3 font-semibold text-gray-600">Koszt PLN</th>
                  <th className="px-4 py-3 font-semibold text-gray-600">Odbiorca</th>
                  <th className="px-4 py-3 font-semibold text-gray-600">Nr zamówienia</th>
                  <th className="px-4 py-3 font-semibold text-gray-600">Rozliczenie</th>
                  <th className="px-4 py-3 font-semibold text-gray-600">Faktura</th>
                </tr>
              </thead>
              <tbody>
                {stockData.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-gray-400">
                      Brak pozycji
                    </td>
                  </tr>
                )}
                {stockData.map((item) => (
                  <tr key={item.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="px-4 py-3 text-gray-600">{item.miesiac ?? "—"}</td>
                    <td className="px-4 py-3 text-gray-600">{fmtDate(item.dataZamowienia)}</td>
                    <td className="px-4 py-3 text-gray-700 max-w-56 truncate">{item.przedmiotZamowienia ?? "—"}</td>
                    <td className="px-4 py-3 font-medium text-gray-900">{fmt(item.kosztPln)}</td>
                    <td className="px-4 py-3 text-gray-600">{item.odbiorca ?? "—"}</td>
                    <td className="px-4 py-3 text-gray-600 text-xs">{item.nrZamowienia ?? "—"}</td>
                    <td className="px-4 py-3 text-gray-600">{item.rozliczenie ?? "—"}</td>
                    <td className="px-4 py-3 text-gray-600 text-xs">{item.faktura ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "bizuteria" && (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200 text-left">
                  <th className="px-4 py-3 font-semibold text-gray-600">Lp.</th>
                  <th className="px-4 py-3 font-semibold text-gray-600">SKU</th>
                  <th className="px-4 py-3 font-semibold text-gray-600">Rodzaj</th>
                  <th className="px-4 py-3 font-semibold text-gray-600">Nazwa</th>
                  <th className="px-4 py-3 font-semibold text-gray-600">Kamień</th>
                  <th className="px-4 py-3 font-semibold text-gray-600">Złoto</th>
                  <th className="px-4 py-3 font-semibold text-gray-600">Masa 585g</th>
                  <th className="px-4 py-3 font-semibold text-gray-600">Cena brutto</th>
                  <th className="px-4 py-3 font-semibold text-gray-600">Status</th>
                </tr>
              </thead>
              <tbody>
                {jewelryData.length === 0 && (
                  <tr>
                    <td colSpan={9} className="px-4 py-10 text-center text-gray-400">
                      Brak biżuterii
                    </td>
                  </tr>
                )}
                {jewelryData.map((item) => (
                  <tr key={item.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="px-4 py-3 text-gray-600">{item.lp ?? "—"}</td>
                    <td className="px-4 py-3 text-xs text-gray-600 font-mono">{item.sku ?? "—"}</td>
                    <td className="px-4 py-3 text-gray-600">{item.rodzajWyrobu ?? "—"}</td>
                    <td className="px-4 py-3 text-gray-700 max-w-40 truncate">{item.nazwaMarketingowa ?? "—"}</td>
                    <td className="px-4 py-3 text-gray-600">{item.typDiamentow ?? "—"}</td>
                    <td className="px-4 py-3 text-gray-600">{item.kolorZlota ?? "—"}</td>
                    <td className="px-4 py-3 text-gray-600">{item.masaZlota585 ? `${item.masaZlota585}g` : "—"}</td>
                    <td className="px-4 py-3 font-medium text-gray-900">{fmt(item.cenaSprzedazyBruttoNew ?? item.cenaSprzedazyBruttoOld)}</td>
                    <td className="px-4 py-3">
                      {item.status && (
                        <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${item.status === "sprzedane" ? "bg-green-100 text-green-700" : "bg-blue-100 text-blue-700"}`}>
                          {item.status}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
