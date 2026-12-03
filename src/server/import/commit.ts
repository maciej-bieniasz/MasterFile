/**
 * Zapis zaimportowanych danych w JEDNEJ transakcji (wszystko albo nic).
 * Każdy rekord dostaje import_source = { sheet, row }. Ten sam plik (hash) nie może być zaimportowany dwa razy.
 */
import { createHash } from "node:crypto";
import { and, asc, eq, ilike, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import {
  appraisals,
  auditLog,
  clients,
  contractors,
  costLines,
  fixedCosts,
  importBatches,
  orderStages,
  priceHistory,
  productionStages,
  products,
  serviceTickets,
  stonePurchases,
  stoneSales,
  stones,
  suppliers,
  workshopOrders,
} from "@/db/schema";
import { normalizeName } from "@/domain/text";
import { orderNumber } from "@/domain/workflow";
import { orderRefOf, parseWorkbook, summarize, type ClientRef, type ImportSummary, type Staged, type StagedOrder } from "./parse";

export type ImportResult = { batchId: string; mode: "dry_run" | "commit"; summary: ImportSummary; created?: Record<string, number>; error?: string };

export async function runImport(
  db: Db,
  file: { name: string; data: Buffer },
  opts: { mode: "dry_run" | "commit"; userId?: string | null; year?: number },
): Promise<ImportResult> {
  const hash = createHash("sha256").update(file.data).digest("hex");
  const staged = await parseWorkbook(file.data, { year: opts.year });
  const summary = summarize(staged);
  if (opts.mode === "commit") {
    const [dup] = await db
      .select({ id: importBatches.id })
      .from(importBatches)
      .where(and(eq(importBatches.fileHash, hash), eq(importBatches.mode, "commit"), eq(importBatches.status, "done")));
    if (dup) {
      const [b] = await db.insert(importBatches).values({ filename: file.name, fileHash: hash, mode: "commit", status: "rejected", report: summary, createdBy: opts.userId ?? null }).returning();
      return { batchId: b.id, mode: "commit", summary, error: "Ten plik został już zaimportowany (identyczny hash). Ponowny import zdublowałby dane." };
    }
  }
  if (opts.mode === "dry_run") {
    const [b] = await db.insert(importBatches).values({ filename: file.name, fileHash: hash, mode: "dry_run", status: "done", report: summary, createdBy: opts.userId ?? null }).returning();
    return { batchId: b.id, mode: "dry_run", summary };
  }
  const created = await db.transaction(async (tx) => commit(tx as unknown as Db, staged, opts.userId ?? null));
  for (const r of summary.reconciliation) if (r.label.startsWith("Zysk ze sprzedaży kamieni")) r.app = "patrz Finanse → Raport marż";
  const [b] = await db
    .insert(importBatches)
    .values({ filename: file.name, fileHash: hash, mode: "commit", status: "done", report: { ...summary, created }, createdBy: opts.userId ?? null })
    .returning();
  await db.insert(auditLog).values({ userId: opts.userId ?? null, entityType: "import", entityId: b.id, action: "import", diff: created });
  return { batchId: b.id, mode: "commit", summary, created };
}

async function nextSeq(db: Db, table: typeof workshopOrders | typeof appraisals, prefix: string) {
  const [r] = await db.select({ max: sql<string | null>`max(${table.number})` }).from(table).where(ilike(table.number, `${prefix}%`));
  const last = r?.max ? Number(r.max.slice(prefix.length)) : 0;
  return Number.isFinite(last) ? last : 0;
}

async function commit(db: Db, s: Staged, userId: string | null) {
  const created: Record<string, number> = {};
  const inc = (k: string, n = 1) => (created[k] = (created[k] ?? 0) + n);

  /* Klienci: dopasowanie do istniejących po znormalizowanej nazwie. */
  const clientIds = new Map<string, string>();
  for (const c of s.clients.values()) {
    const [found] = await db.select({ id: clients.id }).from(clients).where(eq(clients.normalizedName, c.key)).limit(1);
    if (found) {
      clientIds.set(c.key, found.id);
      continue;
    }
    const [row] = await db
      .insert(clients)
      .values({ name: c.name, email: c.email, phone: c.phone, type: c.b2b ? "b2b" : "b2c", normalizedName: c.key, source: "import", importSource: { sheet: "import", row: 0 } })
      .returning({ id: clients.id });
    clientIds.set(c.key, row.id);
    inc("klienci");
  }
  const clientId = (c: ClientRef | null) => (c ? (clientIds.get(c.key) ?? null) : null);

  /* Podwykonawcy: z zakładki + projektanci/oprawiacze wpisani w pipeline. */
  const contractorIds = new Map<string, string>();
  const existing = await db.select().from(contractors);
  for (const c of existing) contractorIds.set(normalizeName(c.name), c.id);
  const ensureContractor = async (name: string | null, specialty: string) => {
    if (!name) return null;
    const key = normalizeName(name);
    const id = contractorIds.get(key);
    if (id) {
      await db
        .update(contractors)
        .set({ specialties: sql`(select array(select distinct unnest(${contractors.specialties} || array[${specialty}]::text[])))` })
        .where(eq(contractors.id, id));
      return id;
    }
    const [row] = await db.insert(contractors).values({ name, specialties: [specialty] }).returning({ id: contractors.id });
    contractorIds.set(key, row.id);
    inc("podwykonawcy");
    return row.id;
  };
  for (const c of s.contractors) await ensureContractor(c.name, c.specialty);

  /* Zlecenia pracowni. */
  const stageDefs = await db.select().from(productionStages).where(eq(productionStages.active, true)).orderBy(asc(productionStages.seq));
  const orderIds = new Map<StagedOrder, string>();
  const seqByYear = new Map<number, number>();
  const sorted = [...s.orders].sort((a, b) => (a.orderDate ?? "9999").localeCompare(b.orderDate ?? "9999") || a.src.row - b.src.row);
  for (const o of sorted) {
    const year = Number((o.orderDate ?? o.completedAt ?? new Date().toISOString()).slice(0, 4));
    if (!seqByYear.has(year)) seqByYear.set(year, await nextSeq(db, workshopOrders, `PR-${year}-`));
    const seq = seqByYear.get(year)! + 1;
    seqByYear.set(year, seq);
    const designerId = await ensureContractor(o.designer, "design");
    const setterId = await ensureContractor(o.setter, "setting");
    const gm = o.revenueNet && Number(o.revenueNet) !== 0 && o.grossProfit ? (Number(o.grossProfit) / Number(o.revenueNet)).toFixed(6) : null;
    const [row] = await db
      .insert(workshopOrders)
      .values({
        number: orderNumber(year, seq),
        clientId: clientId(o.client),
        orderDate: o.orderDate,
        deadline: o.deadline,
        priority: o.priority,
        purchaseType: o.purchaseType,
        highPotential: o.highPotential,
        status: o.status,
        alloy: o.alloy,
        goldColor: o.goldColor,
        designDescription: o.designDescription,
        spec: o.spec,
        mainStoneDescription: o.mainStoneDescription,
        mainStoneCarat: o.mainStoneCarat,
        sideStonesDescription: o.sideStonesDescription,
        sideStonesCarat: o.sideStonesCarat,
        certificate: o.certificate,
        clientSuppliedMetal: o.clientSuppliedMetal,
        castingGrams: o.castingGrams,
        finishedGrams: o.finishedGrams,
        metalCost: o.metalCost,
        totalCostNet: o.totalCostNet,
        revenueNet: o.revenueNet,
        grossProfit: o.grossProfit,
        grossMargin: gm && Math.abs(Number(gm)) < 100 ? gm : null,
        invoices: o.invoices,
        completedAt: o.completedAt ?? (o.status === "done" ? o.orderDate : null),
        reviewStatus: o.reviewStatus,
        referenceNo: o.driveNo,
        orderNo: o.orderNo,
        internalNotes: [o.internalNotes, "Kwoty z arkusza (import)"].filter(Boolean).join(" · "),
        importSource: o.src,
      })
      .returning({ id: workshopOrders.id });
    orderIds.set(o, row.id);
    inc("zlecenia");

    if (o.costs.length) {
      await db.insert(costLines).values(o.costs.map((c) => ({ owner: "order" as const, ownerId: row.id, type: c.type, description: c.description, amountNet: c.amount })));
      inc("pozycjeKosztow", o.costs.length);
    }
    // Etapy tylko dla zleceń w toku: wcześniejsze „zrobione”, bieżący „w trakcie”.
    if (o.status === "in_production" || o.status === "todo" || o.status === "on_hold") {
      const currentIdx = o.currentStage ? stageDefs.findIndex((d) => d.code === o.currentStage) : -1;
      await db.insert(orderStages).values(
        stageDefs.map((d, i) => ({
          orderId: row.id,
          stage: d.code,
          seq: d.seq,
          status: currentIdx < 0 ? ("todo" as const) : i < currentIdx ? ("done" as const) : i === currentIdx ? ("in_progress" as const) : ("todo" as const),
          contractorId: d.code === "design" ? designerId : d.code === "setting" ? setterId : null,
        })),
      );
    }
  }

  /* Dostawcy, zakupy, kamienie, sprzedaż kamieni. */
  const supplierIds = new Map<string, string>();
  for (const sp of await db.select().from(suppliers)) supplierIds.set(sp.name.toLowerCase(), sp.id);
  const certSeen = new Set<string>((await db.select({ c: stones.certificateNo }).from(stones)).map((r) => r.c).filter(Boolean) as string[]);
  const stoneIdByCert = new Map<string, string>();
  for (const p of s.purchases) {
    let supplierId: string | null = null;
    if (p.supplier) {
      const key = p.supplier.toLowerCase();
      supplierId = supplierIds.get(key) ?? null;
      if (!supplierId) {
        const [sp] = await db.insert(suppliers).values({ name: p.supplier, defaultCurrency: p.currency === "PLN" ? "USD" : p.currency }).returning({ id: suppliers.id });
        supplierId = sp.id;
        supplierIds.set(key, sp.id);
        inc("dostawcy");
      }
    }
    const [pu] = await db
      .insert(stonePurchases)
      .values({
        supplierId,
        supplierOrderNo: p.supplierOrderNo,
        purchaseDate: p.purchaseDate,
        currency: p.currency,
        price: p.price,
        fxRate: p.fxRate,
        fxSource: "import",
        costPln: p.costPln,
        paymentStatus: p.paymentStatus,
        paymentAccount: p.paymentAccount,
        deliveryStatus: p.deliveryStatus as typeof stonePurchases.$inferInsert.deliveryStatus,
        settlementCode: p.settlementCode,
        documents: p.documents,
        notes: p.notes,
        importSource: p.src,
      })
      .returning({ id: stonePurchases.id });
    inc("zakupyKamieni");
    let cert = p.stone.certificateNo;
    if (cert && certSeen.has(cert)) {
      s.warnings.push({ sheet: p.src.sheet, cell: `P${p.src.row}`, message: `certyfikat ${cert} występuje wielokrotnie – zapisany tylko przy pierwszym kamieniu` });
      cert = null;
    }
    if (cert) certSeen.add(cert);
    const orderRef = orderRefOf(p);
    const orderId = orderRef ? (orderIds.get(orderRef) ?? null) : null;
    const [st] = await db
      .insert(stones)
      .values({
        kind: p.stone.kind as typeof stones.$inferInsert.kind,
        description: p.stone.description,
        shape: p.stone.shape,
        carat: p.stone.carat,
        color: p.stone.color,
        clarity: p.stone.clarity,
        lab: p.stone.lab,
        certificateNo: cert,
        purpose: p.stone.purpose as typeof stones.$inferInsert.purpose,
        location: (orderRef?.status === "done" ? "client" : p.stone.location) as typeof stones.$inferInsert.location,
        purchaseId: pu.id,
        costPln: p.costPln,
        orderId,
        importSource: p.src,
      })
      .returning({ id: stones.id });
    if (cert) stoneIdByCert.set(cert, st.id);
    inc("kamienie");
    if (orderId) {
      inc("kamienieDoZlecen");
      // Odpowiednik pipeline!Y: koszt kamienia jako automatyczna pozycja zlecenia (tylko gdy arkusz nie miał wartości).
      if (orderRef?.stoneCostMissing)
        await db.insert(costLines).values({ owner: "order", ownerId: orderId, type: "stone", description: p.stone.description, amountNet: p.costPln, stoneId: st.id, auto: true });
    }
    if (p.sale) {
      await db.insert(stoneSales).values({
        stoneId: st.id,
        clientId: clientId(p.recipient),
        saleDate: p.purchaseDate,
        revenueNet: p.sale.revenueNet,
        profit: p.sale.profit ?? (Number(p.sale.revenueNet) - Number(p.costPln)).toFixed(2),
        settlementCode: p.settlementCode,
        invoiceNo: p.sale.invoiceNo,
        importSource: p.src,
      });
      inc("sprzedazeKamieni");
    }
  }

  /* Sejf: kamienie dostępne na sprzedaż → lokalizacja „sejf”. */
  for (const sf of s.safeStones) {
    const id = sf.certKey ? stoneIdByCert.get(sf.certKey) : undefined;
    if (id) {
      await db.update(stones).set({ location: "safe", purpose: "sale" }).where(eq(stones.id, id));
      inc("kamienieWSejfie");
    } else {
      s.warnings.push({ sheet: sf.src.sheet, cell: `G${sf.src.row}`, message: "kamień z sejfu bez dopasowanego zakupu (certyfikat) – dodaj w magazynie ręcznie" });
    }
  }

  /* Biżuteria na sprzedaż. */
  const skuSeen = new Set<string>((await db.select({ s: products.sku }).from(products)).map((r) => r.s).filter(Boolean) as string[]);
  for (const p of s.products) {
    let sku = p.sku;
    if (sku && skuSeen.has(sku)) {
      s.warnings.push({ sheet: p.src.sheet, cell: `Y${p.src.row}`, message: `SKU ${sku} powtórzone – pominięte` });
      sku = null;
    }
    if (sku) skuSeen.add(sku);
    const [row] = await db
      .insert(products)
      .values({
        sku,
        name: p.name,
        marketingName: p.marketingName,
        productType: p.productType,
        collection: p.collection,
        priceTier: p.priceTier,
        goldColor: p.goldColor,
        size: p.size,
        gold585Grams: p.gold585Grams,
        gold750Grams: p.gold750Grams,
        onWebsite: p.onWebsite,
        links: p.links,
        status: p.status,
        salePriceGross: p.salePriceGross,
        targetMarginMultiplier: p.targetMarginMultiplier,
        totalCostNet: p.totalCostNet,
        importSource: p.src,
      })
      .returning({ id: products.id });
    inc("produkty");
    if (p.costs.length) await db.insert(costLines).values(p.costs.map((c) => ({ owner: "product" as const, ownerId: row.id, type: c.type, description: c.description, amountNet: c.amount })));
    if (p.salePriceGross) await db.insert(priceHistory).values({ productId: row.id, priceGross: p.salePriceGross, validFrom: new Date().toISOString().slice(0, 10), reason: "import z arkusza" });
  }

  /* Ekspertyzy. */
  const apSeq = new Map<number, number>();
  for (const a of s.appraisals) {
    const year = Number((a.date ?? new Date().toISOString()).slice(0, 4));
    if (!apSeq.has(year)) apSeq.set(year, await nextSeq(db, appraisals, `EK-${year}-`));
    const seq = apSeq.get(year)! + 1;
    apSeq.set(year, seq);
    await db.insert(appraisals).values({
      number: `EK-${year}-${String(seq).padStart(4, "0")}`,
      appraisalDate: a.date,
      itemType: a.itemType,
      description: a.description,
      inputs: a.inputs,
      result: a.result,
      finalValue: a.finalValue,
      finalValueReason: a.reason,
      importSource: a.src,
    });
    inc("ekspertyzy");
  }

  /* Serwis. */
  for (const t of s.tickets) {
    await db.insert(serviceTickets).values({
      clientId: clientId(t.client),
      serviceType: t.serviceType,
      item: t.item,
      priority: t.priority,
      status: t.status,
      receivedAt: t.receivedAt,
      deadline: t.deadline,
      revenueNet: t.revenueNet,
      notes: t.notes,
      importSource: t.src,
    });
    inc("serwis");
  }

  /* Koszty stałe z P&L. */
  if (s.fixedCosts.length) {
    await db.insert(fixedCosts).values(s.fixedCosts.map((f) => ({ month: f.month, category: f.category, amountNet: f.amountNet, description: f.description, importSource: f.src })));
    inc("kosztyStale", s.fixedCosts.length);
  }

  await db.insert(auditLog).values({ userId, entityType: "import", entityId: "commit", action: "create", diff: created });
  return created;
}
