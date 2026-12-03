import "server-only";
import { and, asc, eq, gte, isNull, lt, ne, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { appraisals, clients, fixedCosts, manualPnlEntries, products, serviceTickets, stoneSales, stones, suppliers, stonePurchases, workshopOrders } from "@/db/schema";
import { dec, sum } from "@/domain/decimal";
import { audit } from "./audit";

export const REVENUE_STREAMS = {
  workshop: "Pracownia (zlecenia)",
  stones: "Sprzedaż kamieni",
  jewelry: "Biżuteria z kolekcji",
  appraisals: "Ekspertyzy",
  service: "Serwis",
  other: "Inne (wpisy ręczne)",
} as const;
export type Stream = keyof typeof REVENUE_STREAMS;

type Money = string;
export interface PnlMonth {
  month: number;
  revenue: Record<Stream, Money>;
  cogs: Record<Stream, Money>;
  revenueTotal: Money;
  cogsTotal: Money;
  grossProfit: Money;
  fixed: Record<string, Money>;
  fixedTotal: Money;
  net: Money;
}

const zero = () => Object.fromEntries(Object.keys(REVENUE_STREAMS).map((k) => [k, "0"])) as Record<Stream, Money>;
const monthOf = (d: string | null) => (d ? Number(d.slice(5, 7)) : null);

/**
 * P&L liczony z rekordów (FR-100), zamiast ręcznych wpisów z zakładki P&L.
 * Przychód i koszt zlecenia w miesiącu realizacji (albo zamówienia, gdy brak daty realizacji);
 * kamienie w miesiącu sprzedaży (koszt = koszt zakupu kamienia); biżuteria w miesiącu sprzedaży.
 * Reklamy liczone raz, jako koszt stały (poprawka B15).
 */
export async function pnl(db: Db, year: number): Promise<PnlMonth[]> {
  const from = `${year}-01-01`;
  const to = `${year + 1}-01-01`;
  const inYear = (d: string | null) => d !== null && d >= from && d < to;
  const months: PnlMonth[] = Array.from({ length: 12 }, (_, i) => ({
    month: i + 1,
    revenue: zero(),
    cogs: zero(),
    revenueTotal: "0",
    cogsTotal: "0",
    grossProfit: "0",
    fixed: {},
    fixedTotal: "0",
    net: "0",
  }));
  const add = (m: number | null, kind: "revenue" | "cogs", s: Stream, v: string | null) => {
    if (!m || v === null) return;
    months[m - 1][kind][s] = dec(months[m - 1][kind][s]).plus(dec(v)).toFixed(2);
  };

  const orders = await db
    .select({ d: sql<string>`coalesce(${workshopOrders.completedAt}, ${workshopOrders.orderDate})`, rev: workshopOrders.revenueNet, cost: workshopOrders.totalCostNet })
    .from(workshopOrders)
    .where(and(isNull(workshopOrders.deletedAt), ne(workshopOrders.status, "cancelled")));
  for (const o of orders) if (inYear(o.d)) {
    add(monthOf(o.d), "revenue", "workshop", o.rev);
    if (o.rev !== null) add(monthOf(o.d), "cogs", "workshop", o.cost);
  }

  const sales = await db
    .select({ d: stoneSales.saleDate, rev: stoneSales.revenueNet, cost: stones.costPln })
    .from(stoneSales)
    .innerJoin(stones, eq(stones.id, stoneSales.stoneId))
    .where(and(gte(stoneSales.saleDate, from), lt(stoneSales.saleDate, to)));
  for (const s of sales) {
    add(monthOf(s.d), "revenue", "stones", s.rev);
    add(monthOf(s.d), "cogs", "stones", s.cost);
  }

  const sold = await db
    .select({ d: products.soldAt, gross: products.salePriceGross, cost: products.totalCostNet })
    .from(products)
    .where(and(isNull(products.deletedAt), eq(products.status, "sold"), gte(products.soldAt, from), lt(products.soldAt, to)));
  for (const p of sold) {
    add(monthOf(p.d), "revenue", "jewelry", p.gross ? dec(p.gross).div("1.23").toFixed(2) : null);
    add(monthOf(p.d), "cogs", "jewelry", p.cost);
  }

  const apps = await db
    .select({ d: appraisals.appraisalDate, fee: appraisals.fee })
    .from(appraisals)
    .where(and(isNull(appraisals.deletedAt), gte(appraisals.appraisalDate, from), lt(appraisals.appraisalDate, to)));
  for (const a of apps) add(monthOf(a.d), "revenue", "appraisals", a.fee);

  const tickets = await db
    .select({ d: serviceTickets.receivedAt, rev: serviceTickets.revenueNet })
    .from(serviceTickets)
    .where(and(isNull(serviceTickets.deletedAt), ne(serviceTickets.status, "cancelled"), gte(serviceTickets.receivedAt, from), lt(serviceTickets.receivedAt, to)));
  for (const t of tickets) add(monthOf(t.d), "revenue", "service", t.rev);

  const manual = await db.select().from(manualPnlEntries).where(and(gte(manualPnlEntries.month, from), lt(manualPnlEntries.month, to)));
  for (const e of manual) add(monthOf(e.month), e.kind === "cost" ? "cogs" : "revenue", "other", e.amountNet);

  const fixed = await db.select().from(fixedCosts).where(and(gte(fixedCosts.month, from), lt(fixedCosts.month, to)));
  for (const f of fixed) {
    const m = months[monthOf(f.month)! - 1];
    m.fixed[f.category] = dec(m.fixed[f.category] ?? 0).plus(dec(f.amountNet)).toFixed(2);
  }

  for (const m of months) {
    m.revenueTotal = sum(...Object.values(m.revenue)).toFixed(2);
    m.cogsTotal = sum(...Object.values(m.cogs)).toFixed(2);
    m.grossProfit = dec(m.revenueTotal).minus(m.cogsTotal).toFixed(2);
    m.fixedTotal = sum(...Object.values(m.fixed)).toFixed(2);
    m.net = dec(m.grossProfit).minus(m.fixedTotal).toFixed(2);
  }
  return months;
}

/* ----------------------------- Koszty stałe ----------------------------- */

export async function listFixedCosts(db: Db, year: number) {
  return db
    .select()
    .from(fixedCosts)
    .where(and(gte(fixedCosts.month, `${year}-01-01`), lt(fixedCosts.month, `${year + 1}-01-01`)))
    .orderBy(asc(fixedCosts.month), asc(fixedCosts.category));
}

export async function addFixedCost(
  db: Db,
  userId: string,
  input: { month: string; category: string; amountNet: string; vatRate: string | null; description: string | null; recurring: boolean; repeatMonths: number },
) {
  const { repeatMonths, ...row } = input;
  const [y, m] = row.month.split("-").map(Number);
  const rows = Array.from({ length: Math.max(1, repeatMonths) }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 + i, 1));
    return { ...row, month: d.toISOString().slice(0, 10) };
  });
  const inserted = await db.insert(fixedCosts).values(rows).returning();
  await audit(db, { userId, entityType: "fixed_cost", entityId: inserted[0].id, action: "create", diff: { ...row, months: rows.length } });
}

export async function deleteFixedCost(db: Db, userId: string, id: string) {
  const [r] = await db.delete(fixedCosts).where(eq(fixedCosts.id, id)).returning();
  if (r) await audit(db, { userId, entityType: "fixed_cost", entityId: id, action: "delete", diff: { month: r.month, category: r.category, amountNet: r.amountNet } });
}

export async function copyRecurring(db: Db, userId: string, fromMonth: string, toMonth: string) {
  const src = await db.select().from(fixedCosts).where(and(eq(fixedCosts.month, fromMonth), eq(fixedCosts.recurring, true)));
  if (!src.length) return 0;
  await db.insert(fixedCosts).values(src.map(({ id: _id, createdAt: _c, importSource: _i, ...r }) => ({ ...r, month: toMonth })));
  await audit(db, { userId, entityType: "fixed_cost", entityId: toMonth, action: "create", diff: { copiedFrom: fromMonth, count: src.length } });
  return src.length;
}

export async function addManualPnl(db: Db, userId: string, e: { month: string; kind: "revenue" | "cost"; stream: string; amountNet: string; description: string | null }) {
  const [r] = await db.insert(manualPnlEntries).values(e).returning();
  await audit(db, { userId, entityType: "fixed_cost", entityId: r.id, action: "create", diff: e });
}

/* ------------------------------ Raport marż ----------------------------- */

export async function marginReport(db: Db, from: string, to: string, opts: { showClient?: boolean } = {}) {
  const orders = await db
    .select({ o: workshopOrders, client: opts.showClient ? clients.name : sql<string | null>`null` })
    .from(workshopOrders)
    .leftJoin(clients, eq(clients.id, workshopOrders.clientId))
    .where(
      and(
        isNull(workshopOrders.deletedAt),
        ne(workshopOrders.status, "cancelled"),
        sql`coalesce(${workshopOrders.completedAt}, ${workshopOrders.orderDate}) >= ${from}`,
        sql`coalesce(${workshopOrders.completedAt}, ${workshopOrders.orderDate}) < ${to}`,
      ),
    )
    .orderBy(asc(workshopOrders.number));
  const bySupplier = await db
    .select({
      supplier: sql<string>`coalesce(${suppliers.name}, 'bez dostawcy')`,
      n: sql<number>`count(*)::int`,
      revenue: sql<string>`coalesce(sum(${stoneSales.revenueNet}),0)`,
      cost: sql<string>`coalesce(sum(${stones.costPln}),0)`,
      profit: sql<string>`coalesce(sum(${stoneSales.profit}),0)`,
    })
    .from(stoneSales)
    .innerJoin(stones, eq(stones.id, stoneSales.stoneId))
    .leftJoin(stonePurchases, eq(stonePurchases.id, stones.purchaseId))
    .leftJoin(suppliers, eq(suppliers.id, stonePurchases.supplierId))
    .where(and(gte(stoneSales.saleDate, from), lt(stoneSales.saleDate, to)))
    .groupBy(sql`coalesce(${suppliers.name}, 'bez dostawcy')`);
  const skus = await db
    .select()
    .from(products)
    .where(and(isNull(products.deletedAt), eq(products.status, "sold"), gte(products.soldAt, from), lt(products.soldAt, to)));
  return { orders, bySupplier, skus };
}
