import "server-only";
import ExcelJS from "exceljs";

export type Col = { header: string; key: string; width?: number; money?: boolean; date?: boolean };
export type Sheet = { name: string; columns: Col[]; rows: Record<string, unknown>[] };

const toNum = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));

/** XLSX z liczbami jako liczbami (nie tekstem) i datami jako datami, żeby dało się dalej liczyć w Excelu. */
export async function toXlsx(sheets: Sheet[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Master File";
  for (const s of sheets) {
    const ws = wb.addWorksheet(s.name.slice(0, 31));
    ws.columns = s.columns.map((c) => ({ header: c.header, key: c.key, width: c.width ?? (c.money ? 14 : 20) }));
    for (const r of s.rows) {
      ws.addRow(
        Object.fromEntries(
          s.columns.map((c) => {
            const v = r[c.key];
            if (c.money) return [c.key, toNum(v)];
            if (c.date && typeof v === "string" && v) return [c.key, new Date(`${v.slice(0, 10)}T12:00:00Z`)];
            return [c.key, v ?? null];
          }),
        ),
      );
    }
    ws.getRow(1).font = { bold: true };
    ws.views = [{ state: "frozen", ySplit: 1 }];
    s.columns.forEach((c, i) => {
      if (c.money) ws.getColumn(i + 1).numFmt = "#,##0.00";
      if (c.date) ws.getColumn(i + 1).numFmt = "dd.mm.yyyy";
    });
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: s.columns.length } };
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** CSV zgodny z polskim Excelem: średnik, przecinek dziesiętny, BOM UTF-8. */
export function toCsv(s: Sheet): string {
  const esc = (v: unknown, c: Col) => {
    if (v === null || v === undefined) return "";
    let str = c.money ? String(v).replace(".", ",") : typeof v === "object" ? JSON.stringify(v) : String(v);
    if (/[";\n]/.test(str)) str = `"${str.replace(/"/g, '""')}"`;
    return str;
  };
  return "﻿" + [s.columns.map((c) => c.header).join(";"), ...s.rows.map((r) => s.columns.map((c) => esc(r[c.key], c)).join(";"))].join("\r\n");
}

export function fileResponse(body: Buffer | string, filename: string, type: "xlsx" | "csv" | "json") {
  const mime = {
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    csv: "text/csv; charset=utf-8",
    json: "application/json; charset=utf-8",
  }[type];
  return new Response(typeof body === "string" ? body : new Uint8Array(body), {
    headers: {
      "Content-Type": mime,
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "Cache-Control": "no-store",
    },
  });
}
