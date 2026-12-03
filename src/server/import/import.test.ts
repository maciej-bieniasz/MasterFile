import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { createDb } from "@/db/client";
import { clients, costLines, stoneSales, stones, workshopOrders } from "@/db/schema";
import { seed } from "@/db/seed";
import { runImport } from "./commit";
import { parseWorkbook, summarize } from "./parse";

/** Syntetyczny skoroszyt o układzie kolumn jak w arkuszu (dane fikcyjne). */
async function workbook() {
  const wb = new ExcelJS.Workbook();
  const pipe = wb.addWorksheet("pipeline");
  pipe.getRow(1).values = ["Client name"];
  const set = (ws: ExcelJS.Worksheet, row: number, cells: Record<string, ExcelJS.CellValue>) => {
    for (const [c, v] of Object.entries(cells)) ws.getCell(`${c}${row}`).value = v;
  };
  set(pipe, 2, { A: "Jan Testowy", D: "Pierścionek testowy", I: new Date("2026-03-02"), L: 585, K: "Yellow", V: "IGI LG100200300", X: "oprawa", Y: { formula: "FILTER(x)", result: undefined } as ExcelJS.CellValue, AB: 300, AD: { formula: "SUM()", result: 2500 }, AE: 6000, AV: "Engagement", F: "Oprawiacz Testowy" });
  set(pipe, 3, { A: "Firma Test Sp. z o.o.", D: "Obrączki", I: new Date("2026-01-10"), X: "zrealizowane", AE: 3000, AD: 1000, AV: "B2B" });
  const s26 = wb.addWorksheet("sprzedaż 2026");
  set(s26, 1, { C: 3.7 });
  set(s26, 3, { B: new Date("2026-02-20"), C: { formula: "D3*$C$1", result: 740 }, D: 200, F: 1, L: "Nivoda", M: "zapłacone", P: "Oval EX EX 0.5ct E VS1", Q: "IGI LG100200300", R: true, T: "Jan Testowy", U: "zrealizowane" });
  set(s26, 4, { B: new Date("2026-02-21"), C: { formula: "D4*$C$1", result: 370 }, D: 100, E: 1, J: 900, K: { formula: "J4-C4", result: 530 }, L: "Nivoda", M: "zapłacone", P: "Round 0.3ct G VS2", Q: "GIA 9988776655", T: "Anna Fikcyjna", U: "zrealizowane" });
  const pnl = wb.addWorksheet("P&L");
  set(pnl, 4, { C: 1000, D: 1000 });
  set(pnl, 5, { A: "Księgowy", C: 1000, D: 1000 });
  const tato = wb.addWorksheet("tato");
  set(tato, 1, { A: "PRYWATNE" });
  wb.addWorksheet("linki");
  return Buffer.from(await wb.xlsx.writeBuffer());
}

describe("import arkusza", () => {
  it("parsuje, pomija zakładki prywatne i łączy kamień ze zleceniem po certyfikacie", async () => {
    const st = await parseWorkbook(await workbook(), { year: 2026 });
    const sum = summarize(st);
    expect(sum.sheets.find((s) => s.name === "tato")?.action).toBe("private");
    expect(JSON.stringify(sum)).not.toContain("PRYWATNE");
    expect(sum.counts).toMatchObject({ zlecenia: 2, zakupyKamieni: 2, sprzedazeKamieni: 1, kosztyStale: 2 });
    expect(st.orders[0]).toMatchObject({ status: "in_production", currentStage: "setting", purchaseType: "engagement", stoneCostMissing: true });
    expect(st.purchases[0]).toMatchObject({ currency: "USD", fxRate: "3.700000", stone: { kind: "lab", forOrder: true, certificateNo: "IGI LG100200300" } });
    expect(st.purchases[1].sale).toMatchObject({ revenueNet: "900", profit: "530" });
  });

  it("zapisuje w transakcji, odtwarza koszt kamienia i blokuje ponowny import", async () => {
    const h = await createDb("pglite://memory");
    await h.migrate();
    await seed(h.db);
    const data = await workbook();
    const dry = await runImport(h.db, { name: "t.xlsx", data }, { mode: "dry_run", year: 2026 });
    expect(dry.created).toBeUndefined();
    expect(await h.db.select().from(workshopOrders)).toHaveLength(0);

    const res = await runImport(h.db, { name: "t.xlsx", data }, { mode: "commit", year: 2026 });
    expect(res.error).toBeUndefined();
    const orders = await h.db.select().from(workshopOrders);
    expect(orders.map((o) => o.number).sort()).toEqual(["PR-2026-0001", "PR-2026-0002"]);
    const b2b = (await h.db.select().from(clients)).find((c) => c.name.startsWith("Firma"));
    expect(b2b?.type).toBe("b2b");
    const ring = orders.find((o) => o.designDescription === "Pierścionek testowy")!;
    const stone = (await h.db.select().from(stones)).find((s) => s.certificateNo === "IGI LG100200300")!;
    expect(stone.orderId).toBe(ring.id);
    const lines = (await h.db.select().from(costLines)).filter((l) => l.ownerId === ring.id);
    expect(lines.find((l) => l.stoneId === stone.id)?.amountNet).toBe("740.00");
    expect(await h.db.select().from(stoneSales)).toHaveLength(1);

    const again = await runImport(h.db, { name: "t.xlsx", data }, { mode: "commit", year: 2026 });
    expect(again.error).toMatch(/już zaimportowany/);
    expect(await h.db.select().from(workshopOrders)).toHaveLength(2);
    await h.close();
  });

  it("liczy kwoty dziesiętnie – bez utraty grosza na float (zysk, netto serwisu, sumy, wyceny)", async () => {
    const wb = new ExcelJS.Workbook();
    const set = (ws: ExcelJS.Worksheet, row: number, cells: Record<string, ExcelJS.CellValue>) => {
      for (const [c, v] of Object.entries(cells)) ws.getCell(`${c}${row}`).value = v;
    };
    const pipe = wb.addWorksheet("pipeline");
    pipe.getRow(1).values = ["Client name"];
    set(pipe, 2, { A: "Klient Duży", D: "Kolia", I: new Date("2026-03-02"), X: "zrealizowane", AE: "99999999999999.99", AD: "0.01" });
    const s26 = wb.addWorksheet("sprzedaż 2026");
    set(s26, 1, { C: 4.1 });
    set(s26, 3, { B: new Date("2026-02-20"), C: 1.005, D: 1, L: "Dostawca", M: "zapłacone", P: "Round 0.1ct", U: "zrealizowane" });
    set(s26, 4, { B: new Date("2026-02-21"), C: { formula: "D4*$C$1", result: undefined } as ExcelJS.CellValue, D: 0.245, L: "Dostawca", M: "zapłacone", P: "Round 0.2ct", U: "zrealizowane" });
    set(s26, 5, { B: new Date("2026-02-22"), C: 10, J: 20, K: 1.005, L: "Dostawca", M: "zapłacone", P: "Round 0.3ct", U: "zrealizowane" });
    const ek = wb.addWorksheet("ekspertyzy");
    set(ek, 2, { A: new Date("2026-03-01"), B: "Pierścionek", D: 1, I: 1.005, K: 1.005, S: 0.1, T: 0.2, U: 0.00575 });
    const zl = wb.addWorksheet("zlecenia");
    set(zl, 2, { A: "Klient Serwis", D: "czyszczenie", H: new Date("2026-03-03"), J: 0.04305 });
    const pnl = wb.addWorksheet("P&L");
    set(pnl, 4, { C: 1.005 });
    set(pnl, 5, { A: "Księgowy", C: 1.005 });
    const st = await parseWorkbook(Buffer.from(await wb.xlsx.writeBuffer()), { year: 2026 });

    expect(st.orders[0].grossProfit).toBe("99999999999999.98");
    expect(st.purchases[0].costPln).toBe("1.01");
    expect(st.purchases[1]).toMatchObject({ costPln: "1.00", fxRate: "4.100000", currency: "EUR" }); // 0,245 × 4,1 = 1,0045 → 1,00
    expect(st.tickets[0].revenueNet).toBe("0.04");
    expect(st.appraisals[0].inputs.stonesUsd).toBe("1.01");
    expect(st.appraisals[0].inputs.marginPct).toBe("0.575");
    expect(st.appraisals[0].result.baseValue).toBe("1.31");
    const rec = (label: string) => st.reconciliation.find((x) => x.label.startsWith(label));
    expect(rec("Koszty stałe 2026")).toMatchObject({ sheet: "1.01", app: "1.01" });
    expect(rec("Zysk ze sprzedaży kamieni 2026")?.sheet).toBe("1.01");
  });

  it("zachowuje dokładnie duże liczby z komórek i nie zapisuje zerowego kursu", async () => {
    const wb = new ExcelJS.Workbook();
    const set = (ws: ExcelJS.Worksheet, row: number, cells: Record<string, ExcelJS.CellValue>) => {
      for (const [c, v] of Object.entries(cells)) ws.getCell(`${c}${row}`).value = v;
    };
    const s26 = wb.addWorksheet("sprzedaż 2026");
    set(s26, 1, { C: 4.05 });
    set(s26, 3, { B: new Date("2026-02-20"), C: 12345678901.23, L: "Dostawca", M: "zapłacone", P: "Round 1ct", U: "zrealizowane" });
    set(s26, 4, { B: new Date("2026-02-21"), C: 0, D: 100, L: "Dostawca", M: "zapłacone", P: "Round 0.2ct", U: "zrealizowane" });
    set(s26, 5, { B: new Date("2026-02-22"), C: { formula: "D5*$C$1", result: undefined } as ExcelJS.CellValue, D: 100, L: "Dostawca", M: "zapłacone", P: "Round 0.3ct", U: "zrealizowane" });
    const st = await parseWorkbook(Buffer.from(await wb.xlsx.writeBuffer()), { year: 2026 });
    expect(st.purchases[0].costPln).toBe("12345678901.23");
    expect(st.purchases[1].fxRate).not.toBe("0.000000");
    expect(Number(st.purchases[1].fxRate)).toBeGreaterThan(0);
    expect(st.warnings.some((w) => w.cell === "C4")).toBe(true);
    expect(st.purchases[2]).toMatchObject({ currency: "USD", fxRate: "4.050000", costPln: "405.00" }); // 4,05 to jeszcze USD
  });

  it("zapis: marża 0 to 0 (nie brak), marża ≥ 100 → brak, zysk sprzedaży kamienia ujemny co do grosza", async () => {
    const wb = new ExcelJS.Workbook();
    const set = (ws: ExcelJS.Worksheet, row: number, cells: Record<string, ExcelJS.CellValue>) => {
      for (const [c, v] of Object.entries(cells)) ws.getCell(`${c}${row}`).value = v;
    };
    const pipe = wb.addWorksheet("pipeline");
    pipe.getRow(1).values = ["Client name"];
    set(pipe, 2, { A: "Klient A", D: "Zero", I: new Date("2026-03-01"), X: "zrealizowane", AE: 1000, AD: 1000 });
    set(pipe, 3, { A: "Klient B", D: "Ogromna", I: new Date("2026-03-02"), X: "zrealizowane", AE: 1, AD: -200 });
    set(pipe, 4, { A: "Klient C", D: "Bez przychodu", I: new Date("2026-03-03"), X: "zrealizowane", AE: 0, AD: 50 });
    const s26 = wb.addWorksheet("sprzedaż 2026");
    set(s26, 3, { B: new Date("2026-02-21"), C: 1000.01, J: 899.995, L: "Dostawca", M: "zapłacone", P: "Round 0.3ct", T: "Klient A", U: "zrealizowane" });
    const h = await createDb("pglite://memory");
    await h.migrate();
    await seed(h.db);
    const res = await runImport(h.db, { name: "t.xlsx", data: Buffer.from(await wb.xlsx.writeBuffer()) }, { mode: "commit", year: 2026 });
    expect(res.error).toBeUndefined();
    const byName = Object.fromEntries((await h.db.select().from(workshopOrders)).map((o) => [o.designDescription, o]));
    expect(byName["Zero"]).toMatchObject({ grossProfit: "0.00", grossMargin: "0.000000" });
    expect(byName["Ogromna"]).toMatchObject({ grossProfit: "201.00", grossMargin: null });
    expect(byName["Bez przychodu"]).toMatchObject({ grossProfit: "-50.00", grossMargin: null });
    const [sale] = await h.db.select().from(stoneSales);
    // Przychód zapisuje się do grosza (900,00), więc zysk musi wynikać z zapisanych kwot: 900,00 − 1000,01.
    expect(sale).toMatchObject({ revenueNet: "900.00", profit: "-100.01" });
    await h.close();
  });
});
