import * as XLSX from "xlsx";
import { PrismaClient } from "../app/generated/prisma/client";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import * as dotenv from "dotenv";
dotenv.config();

const url = process.env.DATABASE_URL ?? "file:prisma/dev.db";
const authToken = process.env.TURSO_AUTH_TOKEN;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const prisma = new PrismaClient({ adapter: new PrismaLibSql({ url, ...(authToken ? { authToken } : {}) }) } as any);

const EXCEL_PATH = process.argv[2] || "/Users/maciejbieniasz/Downloads/Claude Master File.xlsx";

function safeFloat(val: unknown): number | null {
  if (val == null || val === "" || val === "TO DO") return null;
  // Strip currency symbols and spaces: "607.66 zł", "€142.98", "$123"
  const cleaned = String(val).replace(/[^\d.,-]/g, "").replace(",", ".");
  const n = parseFloat(cleaned);
  return isNaN(n) ? null : n;
}

function safeStr(val: unknown): string | null {
  if (val == null || val === "") return null;
  return String(val).trim();
}

function safeDate(val: unknown): Date | null {
  if (val == null || val === "") return null;
  if (val instanceof Date) return val;
  if (typeof val === "number") {
    const d = XLSX.SSF.parse_date_code(val);
    if (d) return new Date(d.y, d.m - 1, d.d);
  }
  const d = new Date(String(val));
  return isNaN(d.getTime()) ? null : d;
}

async function main() {
  console.log(`📂 Wczytuję: ${EXCEL_PATH}`);
  const wb = XLSX.readFile(EXCEL_PATH, { cellDates: true });

  // ─── PIPELINE ──────────────────────────────────────────────────────────────
  console.log("📋 Importuję pipeline...");
  const pipelineWs = wb.Sheets["pipeline"];
  const pipelineRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(pipelineWs, { defval: null, raw: false });

  let pipelineCount = 0;
  for (const row of pipelineRows) {
    const klient = safeStr(row["Klient"]);
    const projekt = safeStr(row["Projekt"]);
    if (!klient && !projekt) continue;

    await prisma.pipelineOrder.create({
      data: {
        klient,
        email: safeStr(row["Email"]),
        telefon: safeStr(row["Telefon"]),
        projekt,
        katalogDriveNr: safeStr(row["Katalog Drive #"]),
        numerZlecenia: safeStr(row["Numer zlecenia"]),
        dataZlecenia: safeDate(row["Data zlecenia"]),
        priorytet: safeStr(row["Priorytet"]),
        zlotoPr: safeStr(row["Złoto pr."]),
        proba: safeFloat(row["Próba"]),
        kamienCentralny: safeStr(row["Kamień centralny"]),
        kamieniBoczne: safeStr(row["Kamienie boczne"]),
        oprawa: safeStr(row["Oprawa"]),
        lapki: safeFloat(row["Łapki"]),
        rozmiar: safeStr(row["Rozmiar"]),
        rozmiarKamienia: safeStr(row["Rozmiar kamienia"]),
        uwagi: safeStr(row["Uwagi"]),
        certyfikat: safeStr(row["Certyfikat"]),
        status: safeStr(row["Status"]),
        faktura: safeStr(row["Faktura"]),
        dataRealizacji: safeDate(row["Data realizacji"]),
        masaOdlewu: safeFloat(row["Masa odlewu (g)"]),
        masaPrzedOprawa: safeFloat(row["Masa przed oprawą (g)"]),
        masaWyrobu: safeFloat(row["Masa wyrobu (g)"]),
        uwagi2: safeStr(row["Uwagi 2"]),
      },
    });
    pipelineCount++;
  }
  console.log(`  ✅ Pipeline: ${pipelineCount} zleceń`);

  // ─── SPRZEDAŻ ──────────────────────────────────────────────────────────────
  console.log("📈 Importuję sprzedaż...");
  const salesWs = wb.Sheets["sprzedaż 2026"];
  if (salesWs) {
    // Row 1 = exchange rates config, row 2 = actual headers
    const salesRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(salesWs, { defval: null, raw: false, range: 1 });
    let salesCount = 0;
    for (const row of salesRows) {
      const przedmiot = safeStr(row["przedmiot zamówienia"]);
      if (!przedmiot && !safeStr(row["dostawca"])) continue;
      await prisma.sale.create({
        data: {
          miesiac: safeStr(row["miesiąc"]),
          dataZamowienia: safeDate(row["data zamówienia"]),
          kosztEur: safeFloat(row["koszt eur"] ?? row["koszt EUR"]),
          natDiamond: safeFloat(row["nat diamond"]) ?? 0,
          labGrown: safeFloat(row["lab-grown"]) ?? 0,
          natMelee: safeFloat(row["nat melee"]) ?? 0,
          lgMelee: safeFloat(row["lg melee"]) ?? 0,
          gemstone: safeFloat(row["gemstone"]) ?? 0,
          przychodNetto: safeFloat(row["przychód netto"]),
          dostawca: safeStr(row["dostawca"]),
          statusPlatnosci: safeStr(row["status płatności"]),
          konto: safeStr(row["konto"]),
          nrZamowienia: safeStr(row["# zamówienia"]),
          przedmiotZamowienia: przedmiot,
          certyfikat: safeStr(row["certyfikat"]),
          odbiorca: safeStr(row["odbiorca"]),
          statusZamowienia: safeStr(row["status zamówienia"]),
          rozliczenie: safeStr(row["rozliczenie"]),
          proforma: safeStr(row["proforma"]),
          faktura: safeStr(row["faktura"]),
          komentarz: safeStr(row["komentarz"]),
        },
      });
      salesCount++;
    }
    console.log(`  ✅ Sprzedaż: ${salesCount} transakcji`);
  }

  // ─── KOSZTY ────────────────────────────────────────────────────────────────
  console.log("💸 Importuję koszty...");
  const expWs = wb.Sheets["koszty 2026"];
  if (expWs) {
    const expRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(expWs, { defval: null, raw: false });
    let expCount = 0;
    for (const row of expRows) {
      if (!safeStr(row["Nazwa"]) && safeFloat(row["Kwota"]) == null) continue;
      await prisma.expense.create({
        data: {
          miesiac: safeStr(row["Miesiąc"]),
          dataZakupu: safeDate(row["Data zakupu"]),
          nazwa: safeStr(row["Nazwa"]),
          nrFaktury: safeStr(row["Nr faktury"]),
          kwota: safeFloat(row["Kwota"]),
          kategoria: "Inne",
        },
      });
      expCount++;
    }
    console.log(`  ✅ Koszty: ${expCount} wpisów`);
  }

  // ─── CENY DIAMENTÓW ────────────────────────────────────────────────────────
  console.log("💎 Importuję ceny diamentów...");
  const cenyWs = wb.Sheets["ceny"];
  if (cenyWs) {
    const cenyRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(cenyWs, { defval: null, raw: false });
    let cenyCount = 0;
    for (const row of cenyRows) {
      if (!safeStr(row["Dealer"]) && !safeFloat(row["Carat"])) continue;
      const carat = safeFloat(row["Carat"]);
      const price = safeFloat(row["Price"]);
      await prisma.diamondPrice.create({
        data: {
          dealer: safeStr(row["Dealer"]),
          shape: safeStr(row["Shape"]),
          carat,
          color: safeStr(row["Color"]),
          clarity: safeStr(row["Clarity"]),
          cut: safeStr(row["Cut"]),
          polish: safeStr(row["Polish"]),
          symmetry: safeStr(row["Symmetry"]),
          cert: safeStr(row["Cert"]),
          fluo: safeStr(row["Fluo"]),
          culet: safeStr(row["Culet"]),
          price,
          avgPricePerCt: carat && price ? price / carat : null,
          comment: safeStr(row["Comment"]),
        },
      });
      cenyCount++;
    }
    console.log(`  ✅ Ceny diamentów: ${cenyCount} pozycji`);
  }

  // ─── STAN MAGAZYNOWY ───────────────────────────────────────────────────────
  console.log("📦 Importuję magazyn...");
  const stockWs = wb.Sheets["stan magazynowy"];
  if (stockWs) {
    // Row 1 = exchange rates config, row 2 = actual headers
    const stockRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(stockWs, { defval: null, raw: false, range: 1 });
    let stockCount = 0;
    for (const row of stockRows) {
      if (!safeStr(row["przedmiot zamówienia"])) continue;
      await prisma.stockItem.create({
        data: {
          miesiac: safeStr(row["miesiąc"]),
          dataZamowienia: safeDate(row["data zamówienia"]),
          kosztUsdEur: safeFloat(row["koszt usd/eur"]),
          przedmiotZamowienia: safeStr(row["przedmiot zamówienia"]),
          odbiorca: safeStr(row["odbiorca"]),
          nrZamowienia: safeStr(row["numer zamówienia"]),
          rozliczenie: safeStr(row["rozliczenie"]),
          faktura: safeStr(row["faktura"]),
        },
      });
      stockCount++;
    }
    console.log(`  ✅ Magazyn: ${stockCount} pozycji`);
  }

  // ─── EKSPERTYZY ───────────────────────────────────────────────────────────
  console.log("🔍 Importuję ekspertyzy...");
  const eksWs = wb.Sheets["ekspertyzy"];
  if (eksWs) {
    const eksRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(eksWs, { defval: null, raw: false });
    let eksCount = 0;
    for (const row of eksRows) {
      if (!safeStr(row["Wyrób"])) continue;
      await prisma.appraisal.create({
        data: {
          data: safeDate(row["Numer ekspertyzy"]),
          wyrob: safeStr(row["Wyrób"]),
          liczbaKamieni: safeFloat(row["Liczba kamieni"]),
          kamienCentralnyCt: safeFloat(row["Kamień centralny [masa ct]"]),
          kamieniBoczneCtTotal: safeFloat(row["Kamienie boczne [masa łączna ct]"]),
          parametry: safeStr(row["Parametry"]),
          cut: safeStr(row["Cut"]),
          fluo: safeStr(row["Fluo"]),
          valuePerCtUsd: safeFloat(row["$ Value/ct (-30% Rapaport)"]),
          kursUsd: safeFloat(row["Kurs usd"]),
          masaZlota: safeFloat(row["Masa złota [g]"]),
          proba: safeFloat(row["Próba"]),
          cenaZlotaUncja: safeFloat(row["Cena złota/uncja"]),
          kosztPracyJubilerskiej: safeFloat(row["Koszt pracy jubilerskiej"]),
          marza: safeFloat(row["Marża"]),
          kwotaFinal: safeFloat(row["Kwota final na ekspertyzie"]),
          komentarz: safeStr(row["Komentarz"]),
        },
      });
      eksCount++;
    }
    console.log(`  ✅ Ekspertyzy: ${eksCount} wycen`);
  }

  // ─── INWESTYCJE ───────────────────────────────────────────────────────────
  console.log("📊 Importuję inwestycje...");
  const invWs = wb.Sheets["inwestycje"];
  if (invWs) {
    const invRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(invWs, { defval: null, raw: false });
    let invCount = 0;
    for (const row of invRows) {
      if (!safeStr(row["__EMPTY"])) continue;
      await prisma.investment.create({
        data: {
          nazwa: safeStr(row["__EMPTY"]),
          kwotaEur: safeFloat(row["euro"]),
          kwotaUsd: safeFloat(row["usd"]),
        },
      });
      invCount++;
    }
    console.log(`  ✅ Inwestycje: ${invCount} pozycji`);
  }

  // ─── SUBSKRYPCJE ──────────────────────────────────────────────────────────
  console.log("🔄 Importuję subskrypcje...");
  const subWs = wb.Sheets["subskrypcje"];
  if (subWs) {
    const subRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(subWs, { defval: null, raw: false });
    let subCount = 0;
    for (const row of subRows) {
      const headers = Object.keys(row);
      const nazwa = safeStr(row[headers[0]]);
      if (!nazwa) continue;
      await prisma.subscription.create({
        data: {
          nazwa,
          odKiedy: safeDate(row[headers[1]]),
          naJakDlugo: safeStr(row[headers[2]]),
          klucz: safeStr(row[headers[3]]),
          email: safeStr(row[headers[4]]),
        },
      });
      subCount++;
    }
    console.log(`  ✅ Subskrypcje: ${subCount} pozycji`);
  }

  // ─── SPRZEDAWCY ───────────────────────────────────────────────────────────
  console.log("🏪 Importuję sprzedawców...");
  const sprzWs = wb.Sheets["sprzedawcy"];
  if (sprzWs) {
    const sprzRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sprzWs, { defval: null, raw: false });
    let sprzCount = 0;
    for (const row of sprzRows) {
      const headers = Object.keys(row);
      const url = safeStr(row[headers[0]]);
      if (!url) continue;
      await prisma.supplier.create({
        data: {
          url,
          kategoria: safeStr(row["HPHT Cubic Press"]) || "diamenty",
        },
      });
      sprzCount++;
    }
    console.log(`  ✅ Sprzedawcy: ${sprzCount} pozycji`);
  }

  console.log("\n🎉 Import zakończony!");
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  prisma.$disconnect();
  process.exit(1);
});
