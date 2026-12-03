import "server-only";
import { and, asc, count, desc, eq, ilike, inArray, isNull, lt, ne, notInArray, or, sql, type SQL } from "drizzle-orm";
import type { Db } from "@/db/client";
import {
  attachments,
  clients,
  contractors,
  costLines,
  orderStages,
  productionStages,
  quotes,
  stones,
  users,
  workshopOrders,
} from "@/db/schema";
import { dec } from "@/domain/decimal";
import { alloyFromCode, orderCost, orderWeights, type CostLineType } from "@/domain/pricing";
import { addDays, currentStage, deriveOrderStatus, orderNumber, todayIso, type OrderStatus, type StageStatus } from "@/domain/workflow";
import { audit } from "./audit";
import { like, PAGE_SIZE, stageList } from "./common";
import { loadSettings, loadSnapshot, persistSnapshot } from "./market/service";

export type Order = typeof workshopOrders.$inferSelect;

export async function nextOrderNumber(db: Db, date: string) {
  const year = Number(date.slice(0, 4));
  const prefix = `PR-${year}-`;
  const [row] = await db
    .select({ max: sql<string | null>`max(${workshopOrders.number})` })
    .from(workshopOrders)
    .where(ilike(workshopOrders.number, `${prefix}%`));
  const last = row?.max ? Number(row.max.slice(prefix.length)) : 0;
  return orderNumber(year, (Number.isFinite(last) ? last : 0) + 1);
}

export interface OrderFilters {
  q?: string;
  status?: string;
  contractor?: string;
  overdue?: boolean;
  open?: boolean;
  /** Tylko zlecenia tego opiekuna (pracownik z „własnymi zleceniami”). */
  owner?: string;
  /** Nazwa klienta w wynikach i szukanie po niej – tylko jawnie (seesClients). Domyślnie ukryte. */
  showClient?: boolean;
  page: number;
  pageSize?: number;
}

export async function listOrders(db: Db, f: OrderFilters) {
  const where: SQL[] = [isNull(workshopOrders.deletedAt)];
  if (f.q) {
    const p = like(f.q);
    where.push(
      or(
        ilike(workshopOrders.number, p),
        ilike(workshopOrders.referenceNo, p),
        ilike(workshopOrders.orderNo, p),
        ilike(workshopOrders.designDescription, p),
        ...(f.showClient ? [ilike(clients.name, p)] : []),
        ilike(workshopOrders.certificate, p),
        ilike(workshopOrders.mainStoneDescription, p),
      )!,
    );
  }
  if (f.owner) where.push(eq(workshopOrders.ownerId, f.owner));
  if (f.status) where.push(eq(workshopOrders.status, f.status as OrderStatus));
  if (f.open) where.push(notInArray(workshopOrders.status, ["done", "cancelled"]));
  if (f.overdue) {
    where.push(lt(workshopOrders.deadline, todayIso()));
    where.push(notInArray(workshopOrders.status, ["done", "cancelled"]));
  }
  if (f.contractor) {
    where.push(
      inArray(
        workshopOrders.id,
        db.select({ id: orderStages.orderId }).from(orderStages).where(eq(orderStages.contractorId, f.contractor)),
      ),
    );
  }
  const cond = and(...where);
  const rows = await db
    .select({ o: workshopOrders, clientName: f.showClient ? clients.name : sql<string | null>`null`, ownerName: sql<string | null>`coalesce(${users.name}, ${users.email})` })
    .from(workshopOrders)
    .leftJoin(clients, eq(clients.id, workshopOrders.clientId))
    .leftJoin(users, eq(users.id, workshopOrders.ownerId))
    .where(cond)
    .orderBy(desc(workshopOrders.orderDate), desc(workshopOrders.number))
    .limit(f.pageSize ?? PAGE_SIZE)
    .offset((f.page - 1) * (f.pageSize ?? PAGE_SIZE));
  const [{ total }] = await db
    .select({ total: count() })
    .from(workshopOrders)
    .leftJoin(clients, eq(clients.id, workshopOrders.clientId))
    .where(cond);
  const ids = rows.map((r) => r.o.id);
  const [stagesByOrder, people] = await Promise.all([currentStages(db, ids), stagePeople(db, ids)]);
  return {
    rows: rows.map((r) => ({
      ...r,
      stage: stagesByOrder.get(r.o.id) ?? null,
      designer: people.get(`${r.o.id}|design`) ?? null,
      setter: people.get(`${r.o.id}|setting`) ?? null,
    })),
    total,
  };
}

/** Projektant (etap „design”) i setter (etap „setting”) zleceń – jak pipeline!E/F. */
async function stagePeople(db: Db, orderIds: string[]) {
  const out = new Map<string, string>();
  if (!orderIds.length) return out;
  const rows = await db
    .select({ orderId: orderStages.orderId, stage: orderStages.stage, name: contractors.name })
    .from(orderStages)
    .innerJoin(contractors, eq(contractors.id, orderStages.contractorId))
    .where(and(inArray(orderStages.orderId, orderIds), inArray(orderStages.stage, ["design", "setting"])));
  for (const r of rows) {
    const k = `${r.orderId}|${r.stage}`;
    const prev = out.get(k);
    if (!prev?.split(", ").includes(r.name)) out.set(k, prev ? `${prev}, ${r.name}` : r.name);
  }
  return out;
}

/** Bieżący etap i podwykonawca dla listy zleceń. */
export async function currentStages(db: Db, orderIds: string[]) {
  const out = new Map<string, { label: string; contractor: string | null; status: StageStatus; dueDate: string | null }>();
  if (!orderIds.length) return out;
  const rows = await db
    .select({ st: orderStages, label: productionStages.label, contractor: contractors.name })
    .from(orderStages)
    .innerJoin(productionStages, eq(productionStages.code, orderStages.stage))
    .leftJoin(contractors, eq(contractors.id, orderStages.contractorId))
    .where(inArray(orderStages.orderId, orderIds));
  const grouped = new Map<string, typeof rows>();
  for (const r of rows) grouped.set(r.st.orderId, [...(grouped.get(r.st.orderId) ?? []), r]);
  for (const [orderId, list] of grouped) {
    const cur = currentStage(list.map((r) => ({ ...r, seq: r.st.seq, status: r.st.status })));
    if (cur) out.set(orderId, { label: cur.label, contractor: cur.contractor, status: cur.st.status, dueDate: cur.st.dueDate });
  }
  return out;
}

/** Dane klienta tylko jawnie (opts.client = seesClients(user)); domyślnie ukryte. */
export async function getOrder(db: Db, id: string, opts: { client: boolean } = { client: false }) {
  const [found] = await db
    .select({ o: workshopOrders, client: clients })
    .from(workshopOrders)
    .leftJoin(clients, eq(clients.id, workshopOrders.clientId))
    .where(and(eq(workshopOrders.id, id), isNull(workshopOrders.deletedAt)));
  if (!found) return null;
  const row = opts.client ? found : { ...found, client: null };
  const [stageRows, lines, orderStones, orderQuotes, files] = await Promise.all([
    db
      .select({ st: orderStages, label: productionStages.label, contractor: contractors.name })
      .from(orderStages)
      .innerJoin(productionStages, eq(productionStages.code, orderStages.stage))
      .leftJoin(contractors, eq(contractors.id, orderStages.contractorId))
      .where(eq(orderStages.orderId, id))
      .orderBy(asc(orderStages.seq)),
    db.select().from(costLines).where(and(eq(costLines.owner, "order"), eq(costLines.ownerId, id))).orderBy(asc(costLines.createdAt)),
    db.select().from(stones).where(and(eq(stones.orderId, id), isNull(stones.deletedAt))),
    db.select().from(quotes).where(eq(quotes.orderId, id)).orderBy(desc(quotes.createdAt)),
    db.select().from(attachments).where(and(eq(attachments.entityType, "order"), eq(attachments.entityId, id))).orderBy(desc(attachments.createdAt)),
  ]);
  const snapshot = row.o.snapshotId ? await loadSnapshot(db, row.o.snapshotId) : null;
  return { ...row, stages: stageRows, costLines: lines, stones: orderStones, quotes: orderQuotes, files, snapshot };
}

export type OrderInput = {
  clientId: string | null;
  /** Opiekun (pracownik); ustawiany w akcji wg uprawnień – patrz server/order-access.ts. */
  ownerId?: string | null;
  orderDate: string | null;
  deadline: string | null;
  priority: string | null;
  purchaseType: string | null;
  highPotential: boolean;
  alloy: number | null;
  goldColor: string | null;
  designDescription: string | null;
  spec: Record<string, string | null>;
  mainStoneDescription: string | null;
  mainStoneCarat: string | null;
  sideStonesDescription: string | null;
  sideStonesCarat: string | null;
  certificate: string | null;
  referenceNo?: string | null;
  orderNo?: string | null;
  clientSuppliedMetal: boolean;
  revenueNet: string | null;
  vatRate: string;
  invoices: { type: string; number: string }[];
  completedAt: string | null;
  reviewStatus: string | null;
  driveUrl: string | null;
  internalNotes: string | null;
};

export async function createOrder(db: Db, userId: string, input: OrderInput, opts: { stages?: string[] } = {}) {
  const orderDate = input.orderDate ?? todayIso();
  const { id: snapshotId, settings } = await persistSnapshot(db).catch(() => ({ id: null, settings: null }));
  const number = await nextOrderNumber(db, orderDate);
  const [o] = await db
    .insert(workshopOrders)
    .values({
      ...input,
      number,
      orderDate,
      deadline: input.deadline ?? addDays(orderDate, settings?.defaultDeadlineDays ?? 35),
      snapshotId,
    })
    .returning();
  const all = await stageList(db);
  const chosen = opts.stages ? all.filter((s) => opts.stages!.includes(s.code)) : all.filter((s) => s.active);
  if (chosen.length) {
    await db.insert(orderStages).values(chosen.map((s) => ({ orderId: o.id, stage: s.code, seq: s.seq })));
  }
  await recalcOrder(db, o.id);
  await audit(db, { userId, entityType: "order", entityId: o.id, action: "create", after: o });
  return o;
}

export async function updateOrder(db: Db, userId: string, id: string, input: Partial<OrderInput>) {
  const [before] = await db.select().from(workshopOrders).where(eq(workshopOrders.id, id));
  if (!before) throw new Error("Nie znaleziono zlecenia.");
  // Termin jak w arkuszu (pipeline!W = data zamówienia + 35 dni), gdy nie wpisano go ręcznie.
  if ("deadline" in input && !input.deadline) {
    const orderDate = input.orderDate ?? before.orderDate;
    if (orderDate) {
      const settings = await loadSettings(db).catch(() => null);
      input = { ...input, deadline: addDays(orderDate, settings?.defaultDeadlineDays ?? 35) };
    }
  }
  await db.update(workshopOrders).set({ ...input, updatedAt: new Date() }).where(eq(workshopOrders.id, id));
  const after = await recalcOrder(db, id);
  await audit(db, { userId, entityType: "order", entityId: id, action: "update", before, after });
  return after;
}

export async function setOrderStatus(db: Db, userId: string, id: string, status: OrderStatus) {
  const [before] = await db.select().from(workshopOrders).where(eq(workshopOrders.id, id));
  const patch: Partial<Order> = { status, updatedAt: new Date() };
  if (status === "done" && !before.completedAt) patch.completedAt = todayIso();
  await db.update(workshopOrders).set(patch).where(eq(workshopOrders.id, id));
  // Zdjęcie wstrzymania/anulowania: status wraca do wyliczonego z etapów.
  if (status === "todo") await refreshOrderStatus(db, id, true);
  await audit(db, { userId, entityType: "order", entityId: id, action: "status", diff: { status: [before.status, status] } });
}

/** Ponownie wylicza status z etapów (po zmianie etapu). */
export async function refreshOrderStatus(db: Db, orderId: string, force = false) {
  const [o] = await db.select().from(workshopOrders).where(eq(workshopOrders.id, orderId));
  const st = await db.select().from(orderStages).where(eq(orderStages.orderId, orderId));
  const next = deriveOrderStatus(force ? "todo" : o.status, st);
  if (next !== o.status) {
    await db
      .update(workshopOrders)
      .set({ status: next, completedAt: next === "done" ? (o.completedAt ?? todayIso()) : o.completedAt, updatedAt: new Date() })
      .where(eq(workshopOrders.id, orderId));
  }
  return next;
}

export async function updateStage(
  db: Db,
  userId: string,
  stageId: string,
  patch: { contractorId?: string | null; status?: StageStatus; dueDate?: string | null; note?: string | null },
) {
  const [before] = await db.select().from(orderStages).where(eq(orderStages.id, stageId));
  if (!before) throw new Error("Nie znaleziono etapu.");
  const set: Partial<typeof orderStages.$inferInsert> = { ...patch };
  if (patch.status === "in_progress" && !before.startedAt) set.startedAt = new Date();
  if (patch.status === "done") set.doneAt = new Date();
  if (patch.status && patch.status !== "done") set.doneAt = null;
  const [after] = await db.update(orderStages).set(set).where(eq(orderStages.id, stageId)).returning();
  await refreshOrderStatus(db, before.orderId);
  await audit(db, { userId, entityType: "order", entityId: before.orderId, action: "stage", diff: { stage: before.stage, ...diffStage(before, after) } });
  return after;
}

function diffStage(a: typeof orderStages.$inferSelect, b: typeof orderStages.$inferSelect) {
  const out: Record<string, unknown> = {};
  for (const k of ["status", "contractorId", "dueDate", "note"] as const) if (a[k] !== b[k]) out[k] = [a[k], b[k]];
  return out;
}

export async function addStage(db: Db, orderId: string, stage: string) {
  const [s] = await db.select().from(productionStages).where(eq(productionStages.code, stage));
  if (!s) throw new Error("Nieznany etap.");
  await db.insert(orderStages).values({ orderId, stage, seq: s.seq });
  await refreshOrderStatus(db, orderId);
}

export async function removeStage(db: Db, stageId: string) {
  const [st] = await db.delete(orderStages).where(eq(orderStages.id, stageId)).returning();
  if (st) await refreshOrderStatus(db, st.orderId);
}

export async function addCostLine(
  db: Db,
  userId: string,
  orderId: string,
  line: { type: CostLineType; description: string | null; amountNet: string; currency: "PLN" | "USD" | "EUR" | null; fxRate: string | null; contractorId: string | null },
) {
  const amountPln = line.currency && line.currency !== "PLN" && line.fxRate ? dec(line.amountNet).mul(dec(line.fxRate)).toFixed(2) : line.amountNet;
  await db.insert(costLines).values({ owner: "order", ownerId: orderId, ...line, amountNet: amountPln });
  await recalcOrder(db, orderId);
  await audit(db, { userId, entityType: "order", entityId: orderId, action: "cost_add", diff: { ...line, amountPln } });
}

export async function removeCostLine(db: Db, userId: string, lineId: string) {
  const [l] = await db.delete(costLines).where(and(eq(costLines.id, lineId), eq(costLines.auto, false))).returning();
  if (l) {
    await recalcOrder(db, l.ownerId);
    await audit(db, { userId, entityType: "order", entityId: l.ownerId, action: "cost_remove", diff: { type: l.type, amountNet: l.amountNet } });
  }
}

/** Kamienie przypięte do zlecenia → automatyczne pozycje kosztowe (zastępuje FILTER z arkusza). */
export async function syncStoneCostLines(db: Db, orderId: string) {
  await db.delete(costLines).where(and(eq(costLines.owner, "order"), eq(costLines.ownerId, orderId), eq(costLines.auto, true)));
  const list = await db.select().from(stones).where(and(eq(stones.orderId, orderId), isNull(stones.deletedAt)));
  const lines = list.map((s) => ({
    owner: "order" as const,
    ownerId: orderId,
    type: s.kind === "melee_natural" || s.kind === "melee_lab" ? "side_stones" : "main_stone",
    description: [s.description ?? s.shape, s.carat ? `${s.carat} ct` : null, s.certificateNo].filter(Boolean).join(" · ") + (s.clientOwned ? " (kamień klienta)" : ""),
    amountNet: s.clientOwned ? "0" : (s.costPln ?? "0"),
    stoneId: s.id,
    auto: true,
  }));
  if (lines.length) await db.insert(costLines).values(lines);
}

/** Przelicza masy, koszt metalu, koszt całkowity, GP i GM% (pipeline AA–AU). */
export async function recalcOrder(db: Db, orderId: string) {
  await syncStoneCostLines(db, orderId);
  const [o] = await db.select().from(workshopOrders).where(eq(workshopOrders.id, orderId));
  const lines = await db.select().from(costLines).where(and(eq(costLines.owner, "order"), eq(costLines.ownerId, orderId), ne(costLines.type, "metal")));
  const snap = o.snapshotId ? await loadSnapshot(db, o.snapshotId) : null;
  let metalCost = "0";
  let total = lines.reduce((acc, l) => acc.plus(dec(l.amountNet)), dec(0));
  let gp: string | null = null;
  let gm: string | null = null;
  if (snap && o.alloy) {
    try {
      const r = orderCost(
        {
          alloy: alloyFromCode(o.alloy),
          castingGrams: o.castingGrams,
          clientSuppliedMetal: o.clientSuppliedMetal,
          costLines: lines.map((l) => ({ type: l.type as CostLineType, amountNet: l.amountNet })),
          revenueNet: o.revenueNet,
        },
        snap.snapshot,
      );
      metalCost = r.metalCost.toFixed(2);
      total = r.totalCostNet;
    } catch {
      // np. brak ceny platyny: koszt metalu pozostaje 0, a karta zlecenia pokazuje ostrzeżenie
    }
  }
  if (o.revenueNet !== null) {
    const g = dec(o.revenueNet).minus(total);
    gp = g.toFixed(2);
    gm = dec(o.revenueNet).isZero() ? null : g.div(dec(o.revenueNet)).toFixed(6);
  }
  const [after] = await db
    .update(workshopOrders)
    .set({ metalCost, totalCostNet: total.toFixed(2), grossProfit: gp, grossMargin: gm })
    .where(eq(workshopOrders.id, orderId))
    .returning();
  return after;
}

export function weightsOf(o: Order) {
  return orderWeights(
    { castingGrams: o.castingGrams, finishedGrams: o.finishedGrams, mainStoneCarat: o.mainStoneCarat, sideStonesCarat: o.sideStonesCarat },
    { caratToGram: "0.2" },
  );
}

/** Aktualizacja parametrów zlecenia do bieżących kursów i cen metali. */
export async function refreshOrderSnapshot(db: Db, userId: string, orderId: string) {
  const { id } = await persistSnapshot(db);
  await db.update(workshopOrders).set({ snapshotId: id }).where(eq(workshopOrders.id, orderId));
  const after = await recalcOrder(db, orderId);
  await audit(db, { userId, entityType: "order", entityId: orderId, action: "snapshot", diff: { snapshotId: id } });
  return after;
}

export async function openOrderOptions(db: Db) {
  const rows = await db
    .select({ id: workshopOrders.id, number: workshopOrders.number, design: workshopOrders.designDescription, client: clients.name })
    .from(workshopOrders)
    .leftJoin(clients, eq(clients.id, workshopOrders.clientId))
    .where(and(isNull(workshopOrders.deletedAt), notInArray(workshopOrders.status, ["cancelled"])))
    .orderBy(desc(workshopOrders.number))
    .limit(500);
  return rows.map((r) => ({ value: r.id, label: `${r.number} · ${r.client ?? "bez klienta"}${r.design ? ` · ${r.design.slice(0, 40)}` : ""}` }));
}

export async function softDeleteOrder(db: Db, userId: string, id: string) {
  await db.update(workshopOrders).set({ deletedAt: new Date() }).where(eq(workshopOrders.id, id));
  await db.update(stones).set({ orderId: null }).where(eq(stones.orderId, id));
  await audit(db, { userId, entityType: "order", entityId: id, action: "delete" });
}

/** Przypięcie kamienia z magazynu do zlecenia: tylko kamień wolny (nieprzypisany, nieusunięty), w jednej transakcji. */
export async function attachStoneToOrder(db: Db, userId: string, orderId: string, stoneId: string) {
  await db.transaction(async (txRaw) => {
    const tx = txRaw as unknown as Db;
    const done = await tx
      .update(stones)
      .set({ orderId, purpose: "order", updatedAt: new Date() })
      .where(and(eq(stones.id, stoneId), isNull(stones.orderId), isNull(stones.deletedAt)))
      .returning({ id: stones.id });
    if (!done.length) throw new Error("Kamień jest już przypisany do innego zlecenia albo nie istnieje.");
    await recalcOrder(tx, orderId);
    await audit(tx, { userId, entityType: "order", entityId: orderId, action: "stone_attach", diff: { stoneId } });
  });
}
