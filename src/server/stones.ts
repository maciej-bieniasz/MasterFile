import "server-only";
import { and, asc, count, desc, eq, ilike, inArray, isNull, ne, or, sql, type SQL } from "drizzle-orm";
import { inTransaction, type Db } from "@/db/client";
import { attachments, clients, stonePurchases, stoneSales, stones, suppliers, workshopOrders } from "@/db/schema";
import { dec, splitAmount } from "@/domain/decimal";
import { stonePurchaseCostPln, stoneSaleProfit } from "@/domain/pricing";
import { normalizeCertificate } from "@/domain/text";
import { audit } from "./audit";
import { like, PAGE_SIZE } from "./common";
import { recalcOrder } from "./orders";

type Currency = "PLN" | "USD" | "EUR";
type Kind = (typeof stones.$inferSelect)["kind"];

export type PurchaseInput = {
  supplierId: string | null;
  supplierOrderNo: string | null;
  purchaseDate: string | null;
  currency: Currency;
  price: string;
  shippingFee: string;
  fxRate: string;
  fxSource: "NBP" | "manual" | "import";
  paymentStatus: (typeof stonePurchases.$inferSelect)["paymentStatus"];
  paymentAccount: string | null;
  deliveryStatus: (typeof stonePurchases.$inferSelect)["deliveryStatus"];
  settlementCode: string | null;
  documents: { type: string; number: string }[];
  notes: string | null;
};

export type StoneInput = {
  kind: Kind;
  shape: string | null;
  carat: string | null;
  pieces: number;
  color: string | null;
  clarity: string | null;
  cut: string | null;
  polish: string | null;
  symmetry: string | null;
  fluorescence: string | null;
  measurements: string | null;
  lab: string | null;
  certificateNo: string | null;
  description: string | null;
  purpose: (typeof stones.$inferSelect)["purpose"];
  location: (typeof stones.$inferSelect)["location"];
  clientOwned: boolean;
};

/** Certyfikat zapisywany w postaci znormalizowanej (klucz unikalny). */
function certKey(raw: string | null) {
  const c = normalizeCertificate(raw);
  return c ? `${c.lab ?? ""}${c.lab ? " " : ""}${c.number}` : raw?.trim() || null;
}

export async function listPurchases(db: Db, f: { q?: string; payment?: string; delivery?: string; supplier?: string; page: number }) {
  const where: SQL[] = [isNull(stonePurchases.deletedAt)];
  if (f.q) {
    const p = like(f.q);
    where.push(
      or(
        ilike(stonePurchases.supplierOrderNo, p),
        ilike(stonePurchases.notes, p),
        inArray(
          stonePurchases.id,
          db
            .select({ id: stones.purchaseId })
            .from(stones)
            .where(or(ilike(stones.description, p), ilike(stones.certificateNo, p))),
        ),
      )!,
    );
  }
  if (f.payment) where.push(eq(stonePurchases.paymentStatus, f.payment as PurchaseInput["paymentStatus"] & string));
  if (f.delivery) where.push(eq(stonePurchases.deliveryStatus, f.delivery as PurchaseInput["deliveryStatus"] & string));
  if (f.supplier) where.push(eq(stonePurchases.supplierId, f.supplier));
  const cond = and(...where);
  const rows = await db
    .select({ p: stonePurchases, supplier: suppliers.name })
    .from(stonePurchases)
    .leftJoin(suppliers, eq(suppliers.id, stonePurchases.supplierId))
    .where(cond)
    .orderBy(desc(stonePurchases.purchaseDate), desc(stonePurchases.createdAt))
    .limit(PAGE_SIZE)
    .offset((f.page - 1) * PAGE_SIZE);
  const [{ total, cost }] = await db
    .select({ total: count(), cost: sql<string>`coalesce(sum(${stonePurchases.costPln}),0)` })
    .from(stonePurchases)
    .where(cond);
  const ids = rows.map((r) => r.p.id);
  const stoneRows = ids.length ? await db.select().from(stones).where(and(inArray(stones.purchaseId, ids), isNull(stones.deletedAt))) : [];
  const byPurchase = new Map<string, typeof stoneRows>();
  for (const s of stoneRows) byPurchase.set(s.purchaseId!, [...(byPurchase.get(s.purchaseId!) ?? []), s]);
  return { rows: rows.map((r) => ({ ...r, stones: byPurchase.get(r.p.id) ?? [] })), total, cost };
}

export async function getPurchase(db: Db, id: string) {
  const [row] = await db
    .select({ p: stonePurchases, supplier: suppliers })
    .from(stonePurchases)
    .leftJoin(suppliers, eq(suppliers.id, stonePurchases.supplierId))
    .where(and(eq(stonePurchases.id, id), isNull(stonePurchases.deletedAt)));
  if (!row) return null;
  const [list, files] = await Promise.all([
    db.select().from(stones).where(and(eq(stones.purchaseId, id), isNull(stones.deletedAt))).orderBy(asc(stones.createdAt)),
    db.select().from(attachments).where(and(eq(attachments.entityType, "purchase"), eq(attachments.entityId, id))),
  ]);
  return { ...row, stones: list, files };
}

export const createPurchase = (db: Db, userId: string, input: PurchaseInput, stone: StoneInput) =>
  inTransaction(db, (tx) => createPurchaseTx(tx, userId, input, stone));

async function createPurchaseTx(db: Db, userId: string, input: PurchaseInput, stone: StoneInput) {
  const costPln = stonePurchaseCostPln(input).toFixed(2);
  const [p] = await db.insert(stonePurchases).values({ ...input, costPln }).returning();
  const [s] = await db
    .insert(stones)
    .values({ ...stone, certificateNo: certKey(stone.certificateNo), purchaseId: p.id, costPln })
    .returning();
  await audit(db, { userId, entityType: "purchase", entityId: p.id, action: "create", after: { ...p, stoneId: s.id } });
  return p;
}

export const updatePurchase = (db: Db, userId: string, id: string, input: PurchaseInput) =>
  inTransaction(db, (tx) => updatePurchaseTx(tx, userId, id, input));

async function updatePurchaseTx(db: Db, userId: string, id: string, input: PurchaseInput) {
  const [before] = await db.select().from(stonePurchases).where(eq(stonePurchases.id, id));
  if (!before) throw new Error("Nie znaleziono zakupu.");
  const costPln = stonePurchaseCostPln(input).toFixed(2);
  const [after] = await db.update(stonePurchases).set({ ...input, costPln, updatedAt: new Date() }).where(eq(stonePurchases.id, id)).returning();
  if (before.costPln !== after.costPln) await allocatePurchaseCost(db, id);
  await audit(db, { userId, entityType: "purchase", entityId: id, action: "update", before, after });
  return after;
}

/**
 * Rozdziela koszt zakupu na kamienie: jeden kamień → cały koszt,
 * kilka → proporcjonalnie do masy (ct × szt.), a bez mas → po równo.
 */
export const allocatePurchaseCost = (db: Db, purchaseId: string) => inTransaction(db, (tx) => allocatePurchaseCostTx(tx, purchaseId));

async function allocatePurchaseCostTx(db: Db, purchaseId: string) {
  const [p] = await db.select().from(stonePurchases).where(eq(stonePurchases.id, purchaseId));
  const list = await db.select().from(stones).where(and(eq(stones.purchaseId, purchaseId), isNull(stones.deletedAt)));
  if (!list.length) return;
  const weights = list.map((s) => (s.carat ? dec(s.carat).mul(s.pieces) : dec(0)));
  const shares = splitAmount(p.costPln, weights);
  for (let i = 0; i < list.length; i++) {
    await db.update(stones).set({ costPln: shares[i] }).where(eq(stones.id, list[i].id));
  }
  const orders = new Set(list.map((s) => s.orderId).filter(Boolean) as string[]);
  for (const o of orders) await recalcOrder(db, o);
}

export const addStoneToPurchase = (db: Db, userId: string, purchaseId: string, stone: StoneInput) =>
  inTransaction(db, (tx) => addStoneToPurchaseTx(tx, userId, purchaseId, stone));

async function addStoneToPurchaseTx(db: Db, userId: string, purchaseId: string, stone: StoneInput) {
  const [s] = await db.insert(stones).values({ ...stone, certificateNo: certKey(stone.certificateNo), purchaseId }).returning();
  await allocatePurchaseCost(db, purchaseId);
  await audit(db, { userId, entityType: "purchase", entityId: purchaseId, action: "update", diff: { addedStone: s.id } });
  return s;
}

export async function createStandaloneStone(db: Db, userId: string, stone: StoneInput, costPln: string | null) {
  const [s] = await db.insert(stones).values({ ...stone, certificateNo: certKey(stone.certificateNo), costPln }).returning();
  await audit(db, { userId, entityType: "stone", entityId: s.id, action: "create", after: s });
  return s;
}

export async function updateStone(db: Db, userId: string, id: string, stone: StoneInput & { costPln?: string | null }) {
  const [before] = await db.select().from(stones).where(eq(stones.id, id));
  if (!before) throw new Error("Nie znaleziono kamienia.");
  const [after] = await db
    .update(stones)
    .set({ ...stone, certificateNo: certKey(stone.certificateNo), updatedAt: new Date() })
    .where(eq(stones.id, id))
    .returning();
  if (before.purchaseId && before.carat !== after.carat) await allocatePurchaseCost(db, before.purchaseId);
  else if (after.orderId) await recalcOrder(db, after.orderId);
  await audit(db, { userId, entityType: "stone", entityId: id, action: "update", before, after });
  return after;
}

export async function listStones(db: Db, f: { q?: string; location?: string; purpose?: string; kind?: string; free?: boolean; page: number }) {
  const where: SQL[] = [isNull(stones.deletedAt)];
  if (f.q) {
    const p = like(f.q);
    where.push(or(ilike(stones.description, p), ilike(stones.certificateNo, p), ilike(stones.shape, p))!);
  }
  if (f.location) where.push(eq(stones.location, f.location as StoneInput["location"]));
  if (f.purpose) where.push(eq(stones.purpose, f.purpose as StoneInput["purpose"]));
  if (f.kind) where.push(eq(stones.kind, f.kind as Kind));
  if (f.free) where.push(isNull(stones.orderId));
  const cond = and(...where);
  const rows = await db
    .select({ s: stones, order: workshopOrders.number, purchaseDate: stonePurchases.purchaseDate, supplier: suppliers.name })
    .from(stones)
    .leftJoin(workshopOrders, eq(workshopOrders.id, stones.orderId))
    .leftJoin(stonePurchases, eq(stonePurchases.id, stones.purchaseId))
    .leftJoin(suppliers, eq(suppliers.id, stonePurchases.supplierId))
    .where(cond)
    .orderBy(desc(stones.createdAt))
    .limit(PAGE_SIZE)
    .offset((f.page - 1) * PAGE_SIZE);
  const [{ total, value }] = await db
    .select({ total: count(), value: sql<string>`coalesce(sum(${stones.costPln}),0)` })
    .from(stones)
    .where(cond);
  return { rows, total, value };
}

export async function getStone(db: Db, id: string, opts: { client: boolean } = { client: false }) {
  const [row] = await db
    // Ze zlecenia tylko numer, projektant i setter: kamienie może przeglądać ktoś bez dostępu do tego zlecenia.
    .select({
      s: stones,
      order: { id: workshopOrders.id, number: workshopOrders.number, ownerId: workshopOrders.ownerId, setterId: workshopOrders.setterId },
      purchase: stonePurchases,
      supplier: suppliers,
    })
    .from(stones)
    .leftJoin(workshopOrders, eq(workshopOrders.id, stones.orderId))
    .leftJoin(stonePurchases, eq(stonePurchases.id, stones.purchaseId))
    .leftJoin(suppliers, eq(suppliers.id, stonePurchases.supplierId))
    .where(and(eq(stones.id, id), isNull(stones.deletedAt)));
  if (!row) return null;
  const [sales, files] = await Promise.all([
    db
      .select({ sale: stoneSales, client: clients })
      .from(stoneSales)
      .leftJoin(clients, eq(clients.id, stoneSales.clientId))
      .where(eq(stoneSales.stoneId, id))
      .orderBy(desc(stoneSales.saleDate)),
    db.select().from(attachments).where(and(eq(attachments.entityType, "stone"), eq(attachments.entityId, id))),
  ]);
  return { ...row, sales: opts.client ? sales : sales.map((s) => ({ ...s, client: null })), files };
}

/** Sprzedaż kamienia klientowi (rejestr sprzedaży: przychód netto, zysk = przychód − koszt). */
export async function sellStone(
  db: Db,
  userId: string,
  stoneId: string,
  input: { clientId: string | null; saleDate: string | null; revenueNet: string; vatRate: string; settlementCode: string | null; invoiceNo: string | null },
) {
  return inTransaction(db, async (tx) => {
    // Najpierw oznaczenie „sprzedany” warunkiem w UPDATE: drugi zapis (podwójne kliknięcie, druga karta) nic nie zmieni.
    const [s] = await tx
      .update(stones)
      .set({ location: "sold", updatedAt: new Date() })
      .where(and(eq(stones.id, stoneId), isNull(stones.deletedAt), ne(stones.location, "sold")))
      .returning();
    if (!s) {
      const [exists] = await tx.select({ id: stones.id }).from(stones).where(and(eq(stones.id, stoneId), isNull(stones.deletedAt)));
      throw new Error(exists ? "Kamień jest już sprzedany." : "Nie znaleziono kamienia.");
    }
    const profit = s.costPln ? stoneSaleProfit(input.revenueNet, s.costPln).toFixed(2) : null;
    const [sale] = await tx.insert(stoneSales).values({ stoneId, ...input, profit }).returning();
    await audit(tx, { userId, entityType: "stone", entityId: stoneId, action: "sale", after: sale });
    return sale;
  });
}

export async function deleteSale(db: Db, userId: string, saleId: string) {
  const [sale] = await db.delete(stoneSales).where(eq(stoneSales.id, saleId)).returning();
  if (sale) {
    await db.update(stones).set({ location: "safe", updatedAt: new Date() }).where(eq(stones.id, sale.stoneId));
    await audit(db, { userId, entityType: "stone", entityId: sale.stoneId, action: "delete", diff: { saleId, revenueNet: sale.revenueNet } });
  }
}

export async function softDeleteStone(db: Db, userId: string, id: string) {
  const [before] = await db.select().from(stones).where(eq(stones.id, id));
  // Certyfikat zwalniany (unikalny klucz), ale zachowany w historii zmian.
  const [s] = await db.update(stones).set({ deletedAt: new Date(), certificateNo: null, orderId: null }).where(eq(stones.id, id)).returning();
  if (before?.orderId) await recalcOrder(db, before.orderId);
  if (s?.purchaseId) await allocatePurchaseCost(db, s.purchaseId);
  await audit(db, { userId, entityType: "stone", entityId: id, action: "delete", diff: { certificateNo: before?.certificateNo } });
}

export async function softDeletePurchase(db: Db, userId: string, id: string) {
  await db.update(stonePurchases).set({ deletedAt: new Date() }).where(eq(stonePurchases.id, id));
  const list = await db.update(stones).set({ deletedAt: new Date(), certificateNo: null }).where(eq(stones.purchaseId, id)).returning();
  for (const o of new Set(list.map((s) => s.orderId).filter(Boolean) as string[])) await recalcOrder(db, o);
  await audit(db, { userId, entityType: "purchase", entityId: id, action: "delete" });
}
