import "server-only";
import { and, asc, count, desc, eq, ilike, isNull, ne, or, type SQL } from "drizzle-orm";
import { inTransaction, type Db } from "@/db/client";
import { attachments, clients, costLines, priceHistory, products } from "@/db/schema";
import { productCost } from "@/domain/pricing";
import { todayIso } from "@/domain/workflow";
import { audit } from "./audit";
import { like, PAGE_SIZE } from "./common";
import { currentSnapshot, loadSnapshot, persistSnapshot } from "./market/service";

export type Product = typeof products.$inferSelect;
export type ProductInput = Omit<typeof products.$inferInsert, "id" | "createdAt" | "updatedAt" | "deletedAt" | "totalCostNet" | "snapshotId" | "importSource">;

export async function listProducts(db: Db, f: { q?: string; status?: string; collection?: string; tier?: string; page: number }) {
  const where: SQL[] = [isNull(products.deletedAt)];
  if (f.q) {
    const p = like(f.q);
    where.push(or(ilike(products.name, p), ilike(products.sku, p), ilike(products.marketingName, p))!);
  }
  if (f.status) where.push(eq(products.status, f.status as Product["status"]));
  if (f.collection) where.push(eq(products.collection, f.collection));
  if (f.tier) where.push(eq(products.priceTier, f.tier));
  const cond = and(...where);
  const rows = await db
    .select()
    .from(products)
    .where(cond)
    .orderBy(asc(products.status), asc(products.name))
    .limit(PAGE_SIZE)
    .offset((f.page - 1) * PAGE_SIZE);
  const [{ total }] = await db.select({ total: count() }).from(products).where(cond);
  return { rows, total };
}

export async function getProduct(db: Db, id: string, opts: { client: boolean } = { client: false }) {
  const [found] = await db
    .select({ p: products, buyer: clients })
    .from(products)
    .leftJoin(clients, eq(clients.id, products.soldToClientId))
    .where(and(eq(products.id, id), isNull(products.deletedAt)));
  if (!found) return null;
  const row = opts.client ? found : { ...found, buyer: null };
  const [lines, history, files] = await Promise.all([
    db.select().from(costLines).where(and(eq(costLines.owner, "product"), eq(costLines.ownerId, id))).orderBy(asc(costLines.createdAt)),
    db.select().from(priceHistory).where(eq(priceHistory.productId, id)).orderBy(desc(priceHistory.validFrom)),
    db.select().from(attachments).where(and(eq(attachments.entityType, "product"), eq(attachments.entityId, id))),
  ]);
  const snap = row.p.snapshotId ? await loadSnapshot(db, row.p.snapshotId) : null;
  return { ...row, lines, history, files, snapshot: snap };
}

/** Wyliczenie SKU na zapisanej migawce albo na bieżących parametrach. */
export async function productCalc(db: Db, p: Product, opts: { current?: boolean } = {}) {
  const lines = await db.select().from(costLines).where(and(eq(costLines.owner, "product"), eq(costLines.ownerId, p.id)));
  const snap = opts.current || !p.snapshotId ? (await currentSnapshot(db)).snapshot : (await loadSnapshot(db, p.snapshotId))!.snapshot;
  return productCost(
    {
      gold585Grams: p.gold585Grams,
      gold750Grams: p.gold750Grams,
      otherCosts: lines.map((l) => l.amountNet),
      targetMultiplier: p.targetMarginMultiplier,
      salePriceGross: p.salePriceGross,
    },
    snap,
  );
}

async function recordPrice(db: Db, productId: string, priceGross: string | null, reason: string) {
  if (!priceGross) return;
  await db.insert(priceHistory).values({ productId, priceGross, validFrom: todayIso(), reason });
}

export async function createProduct(db: Db, userId: string, input: ProductInput) {
  const snap = await persistSnapshot(db).catch(() => null);
  const [p] = await db.insert(products).values({ ...input, snapshotId: snap?.id ?? null }).returning();
  await recordPrice(db, p.id, p.salePriceGross, "cena początkowa");
  await refreshProductCost(db, p.id);
  await audit(db, { userId, entityType: "product", entityId: p.id, action: "create", after: p });
  return p;
}

export async function updateProduct(db: Db, userId: string, id: string, input: ProductInput) {
  const [before] = await db.select().from(products).where(eq(products.id, id));
  if (!before) throw new Error("Nie znaleziono produktu.");
  const [after] = await db.update(products).set({ ...input, updatedAt: new Date() }).where(eq(products.id, id)).returning();
  if (before.salePriceGross !== after.salePriceGross) await recordPrice(db, id, after.salePriceGross, "zmiana ręczna");
  await refreshProductCost(db, id);
  await audit(db, { userId, entityType: "product", entityId: id, action: "update", before, after });
  return after;
}

export async function refreshProductCost(db: Db, id: string) {
  const [p] = await db.select().from(products).where(eq(products.id, id));
  try {
    const r = await productCalc(db, p);
    await db.update(products).set({ totalCostNet: r.costNet.toFixed(2) }).where(eq(products.id, id));
  } catch {
    // brak parametrów rynkowych: koszt zostanie przeliczony po pobraniu kursów
  }
}

/**
 * Przeliczenie wszystkich SKU na bieżącą cenę złota (FR-72).
 * Zwraca podgląd: stary/nowy koszt i sugerowaną cenę; z `apply` zapisuje nową migawkę,
 * a z `updatePrices` także ustawia cenę sprzedaży na sugerowaną (z wpisem w historii cen).
 */
export async function repriceProducts(db: Db, userId: string | null, opts: { apply: boolean; updatePrices: boolean }) {
  const list = await db.select().from(products).where(and(isNull(products.deletedAt), eq(products.status, "in_stock")));
  const snap = opts.apply ? await persistSnapshot(db) : null;
  const out = [];
  for (const p of list) {
    const r = await productCalc(db, p, { current: true });
    out.push({ id: p.id, name: p.name, sku: p.sku, oldCost: p.totalCostNet, newCost: r.costNet.toFixed(2), oldPrice: p.salePriceGross, suggested: r.suggestedPriceGross?.toFixed(0) ?? null });
    if (opts.apply && snap) {
      const patch: Partial<Product> = { snapshotId: snap.id, totalCostNet: r.costNet.toFixed(2), updatedAt: new Date() };
      if (opts.updatePrices && r.suggestedPriceGross) {
        patch.salePriceGross = r.suggestedPriceGross.toFixed(0);
        if (patch.salePriceGross !== p.salePriceGross) await recordPrice(db, p.id, patch.salePriceGross, "przeliczenie wg ceny złota");
      }
      await db.update(products).set(patch).where(eq(products.id, p.id));
    }
  }
  if (opts.apply) await audit(db, { userId, entityType: "product", entityId: "all", action: "price", diff: { count: out.length, updatePrices: opts.updatePrices } });
  return out;
}

export async function addProductCost(db: Db, userId: string, productId: string, line: { type: string; description: string | null; amountNet: string }) {
  await db.insert(costLines).values({ owner: "product", ownerId: productId, ...line });
  await refreshProductCost(db, productId);
  await audit(db, { userId, entityType: "product", entityId: productId, action: "cost_add", diff: line });
}

export async function removeProductCost(db: Db, userId: string, productId: string, lineId: string) {
  const [l] = await db.delete(costLines).where(and(eq(costLines.id, lineId), eq(costLines.ownerId, productId))).returning();
  await refreshProductCost(db, productId);
  if (l) await audit(db, { userId, entityType: "product", entityId: productId, action: "cost_remove", diff: { type: l.type, amountNet: l.amountNet } });
}

/** Sprzedaż produktu; sprzedanego nie da się sprzedać ponownie (warunek w UPDATE – bez wyścigu, kupujący nie zostanie nadpisany). */
export async function sellProduct(db: Db, userId: string, id: string, input: { clientId: string | null; soldAt: string | null; salePriceGross: string | null }) {
  return inTransaction(db, async (tx) => {
    const [before] = await tx.select().from(products).where(and(eq(products.id, id), isNull(products.deletedAt)));
    if (!before) throw new Error("Nie znaleziono produktu.");
    const [after] = await tx
      .update(products)
      .set({
        status: "sold",
        soldToClientId: input.clientId,
        soldAt: input.soldAt ?? todayIso(),
        salePriceGross: input.salePriceGross ?? before.salePriceGross,
        updatedAt: new Date(),
      })
      .where(and(eq(products.id, id), ne(products.status, "sold")))
      .returning();
    if (!after) throw new Error("Produkt jest już sprzedany.");
    if (after.salePriceGross !== before.salePriceGross) await recordPrice(tx, id, after.salePriceGross, "cena sprzedaży");
    await audit(tx, { userId, entityType: "product", entityId: id, action: "sale", before, after });
  });
}
