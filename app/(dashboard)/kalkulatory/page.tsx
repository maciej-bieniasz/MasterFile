"use client";

import { useState } from "react";
import { Calculator } from "lucide-react";

type Tab = "marza" | "wycena" | "zloto";

export default function KalkulatoryPage() {
  const [tab, setTab] = useState<Tab>("marza");

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Kalkulatory</h1>
        <p className="text-gray-500 text-sm mt-0.5">Narzędzia kalkulacyjne z Excela</p>
      </div>

      <div className="flex gap-2 mb-6">
        {(["marza", "wycena", "zloto"] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              tab === t
                ? "bg-blue-600 text-white"
                : "bg-white border border-gray-200 text-gray-600 hover:bg-gray-50"
            }`}
          >
            {t === "marza" ? "Kalkulator marży" : t === "wycena" ? "Wycena wyrobu" : "Skup złota"}
          </button>
        ))}
      </div>

      {tab === "marza" && <MarginCalculator />}
      {tab === "wycena" && <JewelryCalculator />}
      {tab === "zloto" && <GoldCalculator />}
    </div>
  );
}

function MarginCalculator() {
  const [kursUsd, setKursUsd] = useState("3.88");
  const [cenaZakupuUsd, setCenaZakupuUsd] = useState("");
  const [wysylka, setWysylka] = useState("30");
  const [marza, setMarza] = useState("0.40");
  const [vat] = useState(0.23);

  const zakupPln = parseFloat(cenaZakupuUsd) * parseFloat(kursUsd) || 0;
  const wysylkaPln = parseFloat(wysylka) * parseFloat(kursUsd) || 0;
  const cenaSp = (parseFloat(cenaZakupuUsd) + parseFloat(wysylka)) * (1 + parseFloat(marza)) * parseFloat(kursUsd) || 0;
  const zyskNetto = cenaSp - zakupPln - wysylkaPln || 0;
  const cenaSpBrutto = cenaSp * (1 + vat) || 0;

  const margeRule = () => {
    const ct = parseFloat(cenaZakupuUsd) / 1000;
    if (ct <= 0.5) return "40% (do 0.5 ct)";
    if (ct <= 0.59) return "45% (0.51–0.59 ct)";
    if (ct <= 0.69) return "35% (0.60–0.69 ct)";
    return "sprawdź tabelę";
  };

  const fmt = (n: number) => n.toLocaleString("pl-PL", { style: "currency", currency: "PLN", maximumFractionDigits: 2 });

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
          <Calculator className="w-4 h-4 text-blue-600" /> Dane wejściowe
        </h2>
        <div className="space-y-4">
          {[
            ["Kurs USD/PLN", kursUsd, setKursUsd],
            ["Cena zakupu USD (netto)", cenaZakupuUsd, setCenaZakupuUsd],
            ["Wysyłka USD", wysylka, setWysylka],
            ["Marża (np. 0.4 = 40%)", marza, setMarza],
          ].map(([label, val, setter]) => (
            <div key={label as string}>
              <label className="block text-xs font-medium text-gray-600 mb-1">{label as string}</label>
              <input
                type="number"
                step="0.01"
                value={val as string}
                onChange={(e) => (setter as (v: string) => void)(e.target.value)}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          ))}
          <div className="bg-amber-50 rounded-lg p-3 border border-amber-200">
            <p className="text-xs text-amber-700 font-medium">Zalecana marża: {margeRule()}</p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="font-semibold text-gray-900 mb-4">Wynik</h2>
        <div className="space-y-3">
          {[
            ["Koszt zakupu PLN", zakupPln, "text-gray-900"],
            ["Wysyłka PLN", wysylkaPln, "text-gray-900"],
            ["Cena sprzedaży netto PLN", cenaSp, "text-blue-700 text-lg font-bold"],
            ["Cena sprzedaży brutto PLN", cenaSpBrutto, "text-blue-900 text-lg font-bold"],
            ["Zysk netto PLN", zyskNetto, zyskNetto >= 0 ? "text-green-600 font-semibold" : "text-red-600 font-semibold"],
          ].map(([label, val, cls]) => (
            <div key={label as string} className="flex justify-between items-center py-2 border-b border-gray-100 last:border-0">
              <span className="text-sm text-gray-600">{label as string}</span>
              <span className={`text-sm ${cls as string}`}>{fmt(val as number)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function JewelryCalculator() {
  const [kursUsd, setKursUsd] = useState("3.88");
  const [cenaKamieniaUsd, setCenaKamieniaUsd] = useState("");
  const [cenaKamBocznychUsd, setCenaKamBocznychUsd] = useState("0");
  const [masaZlota585, setMasaZlota585] = useState("");
  const [masaZlota750, setMasaZlota750] = useState("0");
  const [cenaZlota585g, setCenaZlota585g] = useState("290");
  const [cenaZlota750g, setCenaZlota750g] = useState("370");
  const [kosztProjekt, setKosztProjekt] = useState("0");
  const [kosztWykonanie, setKosztWykonanie] = useState("0");
  const [marza, setMarza] = useState("1.0");

  const p = parseFloat;
  const kamienPln = p(cenaKamieniaUsd) * p(kursUsd) || 0;
  const kamBoczPln = p(cenaKamBocznychUsd) * p(kursUsd) || 0;
  const zloto585 = p(masaZlota585) * p(cenaZlota585g) || 0;
  const zloto750 = p(masaZlota750) * p(cenaZlota750g) || 0;
  const totalKoszt = kamienPln + kamBoczPln + zloto585 + zloto750 + p(kosztProjekt) + p(kosztWykonanie);
  const cenaNetto = totalKoszt * (1 + p(marza));
  const cenaBrutto = cenaNetto * 1.23;

  const fmt = (n: number) => n.toLocaleString("pl-PL", { style: "currency", currency: "PLN", maximumFractionDigits: 0 });

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
          <Calculator className="w-4 h-4 text-blue-600" /> Parametry wyrobu
        </h2>
        <div className="space-y-3">
          {[
            ["Kurs USD/PLN", kursUsd, setKursUsd],
            ["Kamień centralny USD", cenaKamieniaUsd, setCenaKamieniaUsd],
            ["Kamienie boczne USD", cenaKamBocznychUsd, setCenaKamBocznychUsd],
            ["Masa złota 585 (g)", masaZlota585, setMasaZlota585],
            ["Cena złota 585/g PLN", cenaZlota585g, setCenaZlota585g],
            ["Masa złota 750 (g)", masaZlota750, setMasaZlota750],
            ["Cena złota 750/g PLN", cenaZlota750g, setCenaZlota750g],
            ["Koszt projektu PLN", kosztProjekt, setKosztProjekt],
            ["Koszt wykonania PLN", kosztWykonanie, setKosztWykonanie],
            ["Marża (np. 1.0 = 100%)", marza, setMarza],
          ].map(([label, val, setter]) => (
            <div key={label as string}>
              <label className="block text-xs font-medium text-gray-600 mb-1">{label as string}</label>
              <input type="number" step="0.01" value={val as string}
                onChange={(e) => (setter as (v: string) => void)(e.target.value)}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
          ))}
        </div>
      </div>
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="font-semibold text-gray-900 mb-4">Wycena</h2>
        <div className="space-y-3">
          {[
            ["Kamień centralny PLN", kamienPln, "text-gray-900"],
            ["Kamienie boczne PLN", kamBoczPln, "text-gray-900"],
            ["Złoto 585 PLN", zloto585, "text-gray-900"],
            ["Złoto 750 PLN", zloto750, "text-gray-900"],
            ["Total koszt netto", totalKoszt, "text-gray-900 font-semibold"],
            ["Cena netto z marżą", cenaNetto, "text-blue-700 text-lg font-bold"],
            ["Cena brutto (+23% VAT)", cenaBrutto, "text-blue-900 text-xl font-bold"],
          ].map(([label, val, cls]) => (
            <div key={label as string} className="flex justify-between items-center py-2 border-b border-gray-100 last:border-0">
              <span className="text-sm text-gray-600">{label as string}</span>
              <span className={`text-sm ${cls as string}`}>{fmt(val as number)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function GoldCalculator() {
  const [cenaUncja, setCenaUncja] = useState("");
  const [kursUsd, setKursUsd] = useState("3.88");
  const [masa750, setMasa750] = useState("");
  const [masa585, setMasa585] = useState("");
  const [masa333, setMasa333] = useState("");

  const uncjaG = 31.1035;
  const p = parseFloat;
  const cenaGPr1000 = (p(cenaUncja) * p(kursUsd)) / uncjaG || 0;
  const skup = cenaGPr1000 * 0.95;

  const wartoscGold = (masa: string, proba: number) =>
    p(masa) * skup * (proba / 1000) || 0;

  const fmt = (n: number) => n.toLocaleString("pl-PL", { style: "currency", currency: "PLN", maximumFractionDigits: 2 });

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
          <Calculator className="w-4 h-4 text-yellow-600" /> Parametry złota
        </h2>
        <div className="space-y-3">
          {[
            ["Cena złota / uncja USD", cenaUncja, setCenaUncja],
            ["Kurs USD/PLN (NBP)", kursUsd, setKursUsd],
            ["Masa złota 750 (g)", masa750, setMasa750],
            ["Masa złota 585 (g)", masa585, setMasa585],
            ["Masa złota 333 (g)", masa333, setMasa333],
          ].map(([label, val, setter]) => (
            <div key={label as string}>
              <label className="block text-xs font-medium text-gray-600 mb-1">{label as string}</label>
              <input type="number" step="0.01" value={val as string}
                onChange={(e) => (setter as (v: string) => void)(e.target.value)}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
          ))}
        </div>
      </div>
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="font-semibold text-gray-900 mb-4">Wycena skupu</h2>
        <div className="space-y-3">
          {[
            ["Cena 1g / próba 1000 PLN", cenaGPr1000, "text-gray-900"],
            ["Cena skupu 1g pr.1000 (95%)", skup, "text-gray-900 font-semibold"],
            ["Wartość złota 750 PLN", wartoscGold(masa750, 750), "text-yellow-700 font-semibold"],
            ["Wartość złota 585 PLN", wartoscGold(masa585, 585), "text-yellow-700 font-semibold"],
            ["Wartość złota 333 PLN", wartoscGold(masa333, 333), "text-yellow-700 font-semibold"],
          ].map(([label, val, cls]) => (
            <div key={label as string} className="flex justify-between items-center py-2 border-b border-gray-100 last:border-0">
              <span className="text-sm text-gray-600">{label as string}</span>
              <span className={`text-sm ${cls as string}`}>{fmt(val as number)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
