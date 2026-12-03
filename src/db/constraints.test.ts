/**
 * Ograniczenia CHECK: baza sama odrzuca wartości, które nie mają sensu biznesowego
 * (walidacja w aplikacji ich nie zastępuje). Baza w pamięci, dane zmyślone.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, type DbHandle } from "./client";

let h: DbHandle;
beforeAll(async () => {
  h = await createDb("pglite://memory");
  await h.migrate();
}, 60_000);
afterAll(async () => h?.close());

let n = 0;
const order = (cols: string) => `insert into workshop_orders (number${cols ? ", " + Object.keys(JSON.parse(cols)).join(", ") : ""}) values ('T-${++n}'${cols ? ", " + Object.values(JSON.parse(cols) as Record<string, unknown>).map((v) => (v === null ? "null" : `'${v}'`)).join(", ") : ""})`;
const run = (q: string) => h.db.execute(sql.raw(q));
const rejected = async (q: string) => {
  // naruszenie CHECK = SQLSTATE 23514
  await expect(run(q)).rejects.toMatchObject({ cause: { code: "23514" } });
};

describe("ograniczenia CHECK w bazie", () => {
  it("zlecenie: próba tylko 585 / 750 / 950 (albo brak)", async () => {
    for (const a of [585, 750, 950]) await run(order(JSON.stringify({ alloy: a })));
    await run(order(JSON.stringify({ alloy: null })));
    for (const a of [586, 0, 999, -585]) await rejected(order(JSON.stringify({ alloy: a })));
  });

  it("zlecenie: VAT od 0 do 1", async () => {
    await run(order(JSON.stringify({ vat_rate: "0" })));
    await run(order(JSON.stringify({ vat_rate: "1" })));
    await rejected(order(JSON.stringify({ vat_rate: "-0.01" })));
    await rejected(order(JSON.stringify({ vat_rate: "1.0001" })));
  });

  it("zlecenie: masy nieujemne; zysk i marża MOGĄ być ujemne (strata)", async () => {
    await rejected(order(JSON.stringify({ main_stone_carat: "-0.001" })));
    await rejected(order(JSON.stringify({ casting_grams: "-1" })));
    await run(order(JSON.stringify({ gross_profit: "-50.00", gross_margin: "-0.5" })));
  });

  it("zakup kamienia: cena, wysyłka i koszt ≥ 0, kurs > 0", async () => {
    const p = (price: string, ship: string, fx: string, cost: string) =>
      `insert into stone_purchases (currency, price, shipping_fee, fx_rate, fx_source, cost_pln) values ('USD', ${price}, ${ship}, ${fx}, 'manual', ${cost})`;
    await run(p("0", "0", "3.7", "0"));
    await rejected(p("-1", "0", "3.7", "0"));
    await rejected(p("1", "-1", "3.7", "0"));
    await rejected(p("1", "0", "0", "0"));
    await rejected(p("1", "0", "3.7", "-0.01"));
  });

  it("kamień: co najmniej 1 sztuka, masa i koszt ≥ 0", async () => {
    await run(`insert into stones (kind, pieces) values ('lab', 1)`);
    await rejected(`insert into stones (kind, pieces) values ('lab', 0)`);
    await rejected(`insert into stones (kind, carat) values ('lab', -0.1)`);
    await rejected(`insert into stones (kind, cost_pln) values ('lab', -1)`);
  });

  it("kurs rynkowy > 0, domyślna wysyłka dostawcy ≥ 0", async () => {
    await run(`insert into market_rates (kind, rate_date, value, source) values ('FX_USD', '2026-01-02', 3.7, 'manual')`);
    await rejected(`insert into market_rates (kind, rate_date, value, source) values ('FX_USD', '2026-01-03', 0, 'manual')`);
    await rejected(`insert into suppliers (name, default_shipping_fee) values ('Dostawca X', -1)`);
  });

  it("reguły marży: mnożnik > 0, „od” ≤ „do”, puste granice dozwolone", async () => {
    await run(`insert into margin_rule_sets (version, valid_from) values ('t1', '2026-01-01')`);
    const rule = (from: string, to: string, m: string) =>
      `insert into margin_rules (rule_set_id, category, carat_from, carat_to, multiplier) select id, 'lab', ${from}, ${to}, ${m} from margin_rule_sets where version = 't1'`;
    await run(rule("null", "null", "2"));
    await run(rule("0.5", "null", "2"));
    await run(rule("0.5", "0.5", "2"));
    await rejected(rule("1", "0.5", "2"));
    await rejected(rule("null", "null", "0"));
    await rejected(rule("-0.1", "null", "2"));
  });

  it("VAT w sprzedaży kamieni i kosztach stałych: 0–1, w kosztach stałych może być pusty", async () => {
    await run(`insert into fixed_costs (month, category, amount_net, vat_rate) values ('2026-01-01', 'other', 10, null)`);
    await rejected(`insert into fixed_costs (month, category, amount_net, vat_rate) values ('2026-01-01', 'other', 10, 1.01)`);
  });

  it("migracja 0005 dodaje ograniczenia jako NOT VALID (nie blokuje bazy ze starymi danymi z arkusza)", async () => {
    const names = [...readFileSync(path.resolve(__dirname, "../../drizzle/0005_check_constraints.sql"), "utf8").matchAll(/ADD CONSTRAINT "(\w+)"/g)].map((m) => m[1]);
    expect(names).toHaveLength(19);
    const r = (await run(`select conname, convalidated from pg_constraint where contype = 'c' and connamespace = 'public'::regnamespace`)) as unknown as {
      rows: { conname: string; convalidated: boolean }[];
    };
    const of0005 = r.rows.filter((x) => names.includes(x.conname));
    expect(of0005).toHaveLength(19);
    expect(of0005.filter((x) => x.convalidated).map((x) => x.conname)).toEqual([]);
  });

  it("istnieją ograniczenia dla pozostałych tabel z kwotami i VAT", async () => {
    const r = (await run(`select conname from pg_constraint where contype = 'c' and connamespace = 'public'::regnamespace`)) as unknown as {
      rows: { conname: string }[];
    };
    const names = r.rows.map((x) => x.conname);
    for (const c of [
      "stone_sales_vat_rate_check",
      "cost_lines_fx_rate_check",
      "products_amounts_check",
      "price_history_price_gross_check",
      "appraisals_amounts_check",
      "service_tickets_payout_check",
      "gold_buybacks_amounts_check",
      "fixed_costs_vat_rate_check",
      "margin_rules_values_check",
      "attachments_size_check",
    ])
      expect(names, c).toContain(c);
  });
});
