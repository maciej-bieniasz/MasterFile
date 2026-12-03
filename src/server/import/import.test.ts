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
});
