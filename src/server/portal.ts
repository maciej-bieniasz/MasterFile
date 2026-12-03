import "server-only";
import { and, asc, eq, isNull } from "drizzle-orm";
import type { Db } from "@/db/client";
import { attachments, orderStages, productionStages, workshopOrders } from "@/db/schema";
import type { StageStatus } from "@/domain/workflow";
import { audit } from "./audit";
import { saveUpload } from "./attachments";
import { recalcOrder, refreshOrderStatus } from "./orders";

/**
 * Widok podwykonawcy (FR-50..53): wyłącznie pola techniczne zleceń, w których ma etap.
 * Celowo bez klienta, kwot, kosztów, faktur i notatek wewnętrznych.
 */
const TECH = {
  id: workshopOrders.id,
  number: workshopOrders.number,
  status: workshopOrders.status,
  alloy: workshopOrders.alloy,
  goldColor: workshopOrders.goldColor,
  designDescription: workshopOrders.designDescription,
  spec: workshopOrders.spec,
  mainStoneDescription: workshopOrders.mainStoneDescription,
  mainStoneCarat: workshopOrders.mainStoneCarat,
  sideStonesDescription: workshopOrders.sideStonesDescription,
  sideStonesCarat: workshopOrders.sideStonesCarat,
  castingGrams: workshopOrders.castingGrams,
  finishedGrams: workshopOrders.finishedGrams,
  weightNote: workshopOrders.weightNote,
};

export type PortalOrder = Awaited<ReturnType<typeof portalOrder>>;

export async function portalStages(db: Db, contractorId: string) {
  return db
    .select({ st: orderStages, label: productionStages.label, o: TECH })
    .from(orderStages)
    .innerJoin(workshopOrders, eq(workshopOrders.id, orderStages.orderId))
    .innerJoin(productionStages, eq(productionStages.code, orderStages.stage))
    .where(and(eq(orderStages.contractorId, contractorId), isNull(workshopOrders.deletedAt)))
    .orderBy(asc(orderStages.dueDate), asc(workshopOrders.number));
}

export async function portalOrder(db: Db, contractorId: string, orderId: string) {
  const mine = await db
    .select({ st: orderStages, label: productionStages.label })
    .from(orderStages)
    .innerJoin(productionStages, eq(productionStages.code, orderStages.stage))
    .where(and(eq(orderStages.orderId, orderId), eq(orderStages.contractorId, contractorId)))
    .orderBy(asc(orderStages.seq));
  if (!mine.length) return null;
  const [o] = await db
    .select(TECH)
    .from(workshopOrders)
    .where(and(eq(workshopOrders.id, orderId), isNull(workshopOrders.deletedAt)));
  if (!o) return null;
  const files = await db
    .select()
    .from(attachments)
    .where(and(eq(attachments.entityType, "order"), eq(attachments.entityId, orderId), eq(attachments.visibility, "contractor")));
  return { o, stages: mine, files };
}

async function assertOwnStage(db: Db, contractorId: string, stageId: string) {
  const [st] = await db.select().from(orderStages).where(and(eq(orderStages.id, stageId), eq(orderStages.contractorId, contractorId)));
  if (!st) throw new Error("To nie jest Twój etap.");
  return st;
}

const CONTRACTOR_STATUSES: StageStatus[] = ["todo", "in_progress", "done", "blocked"];

export async function contractorUpdateStage(db: Db, userId: string, contractorId: string, stageId: string, status: StageStatus, note: string | null) {
  if (!CONTRACTOR_STATUSES.includes(status)) throw new Error("Niedozwolony status.");
  const st = await assertOwnStage(db, contractorId, stageId);
  await db
    .update(orderStages)
    .set({
      status,
      note,
      startedAt: status === "in_progress" && !st.startedAt ? new Date() : st.startedAt,
      doneAt: status === "done" ? new Date() : null,
    })
    .where(eq(orderStages.id, stageId));
  await refreshOrderStatus(db, st.orderId);
  await audit(db, { userId, entityType: "order", entityId: st.orderId, action: "stage", diff: { stage: st.stage, status: [st.status, status], note } });
}

export async function contractorSaveWeights(
  db: Db,
  userId: string,
  contractorId: string,
  orderId: string,
  w: { castingGrams: string | null; finishedGrams: string | null; weightNote: string | null },
) {
  const own = await db
    .select({ id: orderStages.id })
    .from(orderStages)
    .where(and(eq(orderStages.orderId, orderId), eq(orderStages.contractorId, contractorId)));
  if (!own.length) throw new Error("Brak dostępu do zlecenia.");
  const [before] = await db.select().from(workshopOrders).where(eq(workshopOrders.id, orderId));
  const patch = Object.fromEntries(Object.entries(w).filter(([, v]) => v !== null));
  if (!Object.keys(patch).length) return;
  await db.update(workshopOrders).set(patch).where(eq(workshopOrders.id, orderId));
  await recalcOrder(db, orderId);
  await audit(db, {
    userId,
    entityType: "order",
    entityId: orderId,
    action: "weights",
    diff: Object.fromEntries(Object.keys(patch).map((k) => [k, [before[k as keyof typeof before], patch[k]]])),
  });
}

export async function contractorUpload(db: Db, userId: string, contractorId: string, orderId: string, files: File[]) {
  const own = await db
    .select({ id: orderStages.id })
    .from(orderStages)
    .where(and(eq(orderStages.orderId, orderId), eq(orderStages.contractorId, contractorId)));
  if (!own.length) throw new Error("Brak dostępu do zlecenia.");
  for (const f of files) await saveUpload(db, userId, "order", orderId, f, "contractor");
}

export async function contractorOrderIds(db: Db, contractorId: string) {
  const rows = await db.select({ id: orderStages.orderId }).from(orderStages).where(eq(orderStages.contractorId, contractorId));
  return [...new Set(rows.map((r) => r.id))];
}
