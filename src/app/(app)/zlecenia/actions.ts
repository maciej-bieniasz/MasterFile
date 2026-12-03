"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { costLines, stones, workshopOrders } from "@/db/schema";
import type { ActionResult } from "@/components/action-form";
import { COST_LINE_TYPES } from "@/domain/pricing";
import { assertPermission } from "@/server/auth/dal";
import { ForbiddenError, can, seesAllOrders, seesClients } from "@/server/auth/policy";
import { assertOrderAccess, assertStageInOrder, assertValidOwner, resolveOwner } from "@/server/order-access";
import { checkbox, optDate, optDecimal, optText, optUuid, parseForm, reqDecimal, runAction, optVatRate } from "@/server/forms";
import { fxRateOn } from "@/server/market/service";
import {
  addCostLine,
  addStage,
  createOrder,
  recalcOrder,
  attachStoneToOrder,
  refreshOrderSnapshot,
  removeCostLine,
  removeStage,
  setOrderStatus,
  softDeleteOrder,
  updateOrder,
  updateStage,
  CLIENT_PROFILE_FIELDS,
} from "@/server/orders";
import { audit } from "@/server/audit";
import { dictionaryOptions } from "@/server/common";
import { netFromGross } from "@/domain/decimal";

const SPEC_KEYS = ["setting", "prongs", "size", "referenceImage", "engraving", "comments"] as const;

const orderSchema = z.object({
  clientId: optUuid,
  referenceNo: optText,
  orderNo: optText,
  orderDate: optDate,
  deadline: optDate,
  priority: optText,
  purchaseType: optText,
  highPotential: checkbox,
  alloy: z
    .string()
    .optional()
    .transform((v) => (v ? Number(v) : null)),
  goldColor: optText,
  designDescription: optText,
  spec_setting: optText,
  spec_prongs: optText,
  spec_size: optText,
  spec_referenceImage: optText,
  spec_engraving: optText,
  spec_comments: optText,
  mainStoneDescription: optText,
  mainStoneCarat: optDecimal,
  sideStonesDescription: optText,
  sideStonesCarat: optDecimal,
  certificate: optText,
  clientSuppliedMetal: checkbox,
  revenueNet: optDecimal,
  revenueGross: optDecimal,
  vatRate: optVatRate,
  invoiceNumbers: optText,
  completedAt: optDate,
  reviewStatus: optText,
  driveUrl: optText,
  internalNotes: optText,
  stages: z.array(z.string()).optional(),
  /** Projektant (kolumna owner_id). "" = brak; niepoprawny identyfikator to błąd (nie ciche wyczyszczenie). */
  ownerId: z
    .union([z.literal(""), z.uuid("Niepoprawny projektant"), z.null(), z.undefined()])
    .optional()
    .transform((v) => v || null),
  /** Setter. "" = brak; niepoprawny identyfikator to błąd. */
  setterId: z
    .union([z.literal(""), z.uuid("Niepoprawny setter"), z.null(), z.undefined()])
    .optional()
    .transform((v) => v || null),
});

function toInput(d: z.output<typeof orderSchema>, finance: boolean) {
  const spec = Object.fromEntries(SPEC_KEYS.map((k) => [k, d[`spec_${k}`]]));
  // Przychód: netto albo brutto (przeliczane po VAT zlecenia).
  let revenueNet = d.revenueNet;
  if (!revenueNet && d.revenueGross) revenueNet = netFromGross(d.revenueGross, d.vatRate);
  const base = {
    clientId: d.clientId,
    referenceNo: d.referenceNo,
    orderNo: d.orderNo,
    orderDate: d.orderDate,
    deadline: d.deadline,
    priority: d.priority,
    purchaseType: d.purchaseType,
    highPotential: d.highPotential,
    alloy: d.alloy,
    goldColor: d.goldColor,
    designDescription: d.designDescription,
    spec,
    mainStoneDescription: d.mainStoneDescription,
    mainStoneCarat: d.mainStoneCarat,
    sideStonesDescription: d.sideStonesDescription,
    sideStonesCarat: d.sideStonesCarat,
    certificate: d.certificate,
    clientSuppliedMetal: d.clientSuppliedMetal,
    completedAt: d.completedAt,
    reviewStatus: d.reviewStatus,
    driveUrl: d.driveUrl,
    internalNotes: d.internalNotes,
  };
  if (!finance) return base;
  return {
    ...base,
    revenueNet,
    vatRate: d.vatRate,
    invoices: (d.invoiceNumbers ?? "")
      .split(/[,;\n]/)
      .map((s) => s.trim())
      .filter(Boolean)
      .map((number) => ({ type: /^pro/i.test(number) ? "proforma" : "invoice", number })),
  };
}

/** Checkboxy formularza zlecenia – zawsze renderowane, więc brak w FormData znaczy „odznaczony”. */
const ORDER_CHECKBOXES = new Set(["highPotential", "clientSuppliedMetal"]);

/**
 * Edycja: zapisujemy tylko pola, które formularz wysłał. Pole niewyświetlane danej roli
 * (np. „Rozliczenie” bez uprawnienia do kwot) nie może być po cichu wyczyszczone.
 * Pole wysłane puste nadal czyści wartość.
 */
function onlySubmitted<T extends Record<string, unknown>>(input: T, fd: FormData): Partial<T> {
  const sent = (k: string) => {
    if (ORDER_CHECKBOXES.has(k)) return true;
    if (k === "spec") return [...fd.keys()].some((f) => f.startsWith("spec_"));
    if (k === "invoices") return fd.has("invoiceNumbers");
    if (k === "revenueNet") return fd.has("revenueNet") || fd.has("revenueGross");
    return fd.has(k);
  };
  return Object.fromEntries(Object.entries(input).filter(([k]) => sent(k))) as Partial<T>;
}

export async function saveOrderAction(id: string | null, _: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("orders.write");
    const p = parseForm(orderSchema, fd);
    if ("error" in p) return { error: p.error };
    const finance = can(user, "orders.finance");
    const input: Partial<ReturnType<typeof toInput>> = toInput(p.data, finance);
    // Bez dostępu do danych klientów pole „Klient” nie jest wyświetlane – nie zmieniamy klienta zlecenia.
    // To samo dotyczy profilu klienta w zleceniu (typ zakupu, opinia, wysoki potencjał).
    if (!seesClients(user)) for (const k of ["clientId", ...CLIENT_PROFILE_FIELDS] as const) delete input[k];
    const { db } = await getDb();
    const [current] = id ? await db.select({ ownerId: workshopOrders.ownerId, setterId: workshopOrders.setterId }).from(workshopOrders).where(eq(workshopOrders.id, id)) : [];
    if (id) await assertOrderAccess(db, user, id);
    // Projektant: pracownik z „własnymi zleceniami” zakłada na siebie i nie przepisuje zleceń na innych.
    const requested = fd.has("ownerId") ? p.data.ownerId : id ? undefined : null;
    const ownerId = id && !seesAllOrders(user) ? undefined : resolveOwner(user, requested);
    // Sprawdzaj tylko zmianę – zapis formularza nie może się wywrócić na zablokowanym, dotychczasowym projektancie.
    if (ownerId !== undefined && ownerId !== current?.ownerId) await assertValidOwner(db, ownerId);
    if (ownerId !== undefined) Object.assign(input, { ownerId });
    // Setter: przypisuje tylko osoba widząca wszystkie zlecenia; „własne” – pole ignorowane (nowe zlecenie bez settera).
    const setterId = seesAllOrders(user) && fd.has("setterId") ? p.data.setterId : undefined;
    if (setterId !== undefined && setterId !== current?.setterId) await assertValidOwner(db, setterId, "setter");
    if (setterId !== undefined) Object.assign(input, { setterId });
    if (id) {
      await updateOrder(db, user.id, id, onlySubmitted(input, fd));
      revalidatePath(`/zlecenia/${id}`);
      return { ok: "Zapisano." };
    }
    const o = await createOrder(
      db,
      user.id,
      { revenueNet: null, vatRate: "0.23", invoices: [], ...input } as Parameters<typeof createOrder>[2],
      { stages: p.data.stages },
    );
    revalidatePath("/zlecenia");
    redirect(`/zlecenia/${o.id}`);
  });
}

const statusSchema = z.enum(["todo", "in_production", "to_ship", "done", "on_hold", "cancelled"]);

export async function setOrderStatusAction(id: string, fd: FormData) {
  const user = await assertPermission("orders.write");
  const status = statusSchema.parse(fd.get("status"));
  const { db } = await getDb();
  await assertOrderAccess(db, user, id);
  await setOrderStatus(db, user.id, id, status);
  revalidatePath(`/zlecenia/${id}`);
  revalidatePath("/zlecenia");
}

const stageSchema = z.object({
  contractorId: optUuid,
  status: z.enum(["todo", "in_progress", "done", "blocked", "skipped"]),
  dueDate: optDate,
  note: optText,
});

export async function updateStageAction(orderId: string, stageId: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("orders.write");
    const p = parseForm(stageSchema, fd);
    if ("error" in p) return { error: p.error };
    const { db } = await getDb();
    await assertOrderAccess(db, user, orderId);
    await assertStageInOrder(db, stageId, orderId);
    await updateStage(db, user.id, stageId, p.data);
    revalidatePath(`/zlecenia/${orderId}`);
    return { ok: "Zapisano etap." };
  });
}

export async function addStageAction(orderId: string, fd: FormData) {
  const user = await assertPermission("orders.write");
  const { db } = await getDb();
  await assertOrderAccess(db, user, orderId);
  await addStage(db, orderId, String(fd.get("stage")));
  revalidatePath(`/zlecenia/${orderId}`);
}

export async function removeStageAction(orderId: string, stageId: string) {
  const user = await assertPermission("orders.write");
  const { db } = await getDb();
  await assertOrderAccess(db, user, orderId);
  await assertStageInOrder(db, stageId, orderId);
  await removeStage(db, stageId);
  revalidatePath(`/zlecenia/${orderId}`);
}

const costSchema = z.object({
  type: z.enum(COST_LINE_TYPES),
  description: optText,
  amount: reqDecimal("Kwota"),
  currency: z.enum(["PLN", "USD", "EUR"]),
  contractorId: optUuid,
});

export async function addCostLineAction(orderId: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("orders.finance");
    const p = parseForm(costSchema, fd);
    if ("error" in p) return { error: p.error };
    const { db } = await getDb();
    await assertOrderAccess(db, user, orderId);
    let fxRate: string | null = null;
    if (p.data.currency !== "PLN") {
      const r = await fxRateOn(db, p.data.currency, null);
      if (!r) return { error: `Brak kursu ${p.data.currency}. Pobierz kursy NBP.` };
      fxRate = r.value;
    }
    await addCostLine(db, user.id, orderId, {
      type: p.data.type,
      description: p.data.description,
      amountNet: p.data.amount,
      currency: p.data.currency,
      fxRate,
      contractorId: p.data.contractorId,
    });
    revalidatePath(`/zlecenia/${orderId}`);
    return { ok: "Dodano koszt." };
  });
}

export async function removeCostLineAction(orderId: string, lineId: string) {
  const user = await assertPermission("orders.finance");
  const { db } = await getDb();
  await assertOrderAccess(db, user, orderId);
  await assertCostLineInOrder(db, lineId, orderId);
  await removeCostLine(db, user.id, lineId);
  revalidatePath(`/zlecenia/${orderId}`);
}

const weightsSchema = z.object({ castingGrams: optDecimal, finishedGrams: optDecimal, weightNote: optText });

export async function saveWeightsAction(orderId: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("orders.write");
    const p = parseForm(weightsSchema, fd);
    if ("error" in p) return { error: p.error };
    const { db } = await getDb();
    await assertOrderAccess(db, user, orderId);
    const [before] = await db.select().from(workshopOrders).where(eq(workshopOrders.id, orderId));
    await db.update(workshopOrders).set(p.data).where(eq(workshopOrders.id, orderId));
    const after = await recalcOrder(db, orderId);
    await audit(db, { userId: user.id, entityType: "order", entityId: orderId, action: "weights", before, after });
    revalidatePath(`/zlecenia/${orderId}`);
    return { ok: "Zapisano masy." };
  });
}

export async function attachStoneAction(orderId: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("orders.write");
    const stoneId = optUuid.parse(fd.get("stoneId"));
    if (!stoneId) return { error: "Wybierz kamień." };
    const { db } = await getDb();
    await assertOrderAccess(db, user, orderId);
    await attachStoneToOrder(db, user.id, orderId, stoneId);
    revalidatePath(`/zlecenia/${orderId}`);
    return { ok: "Kamień przypisany – koszt doliczony automatycznie." };
  });
}

export async function detachStoneAction(orderId: string, stoneId: string) {
  const user = await assertPermission("orders.write");
  const { db } = await getDb();
  await assertOrderAccess(db, user, orderId);
  await assertStoneInOrder(db, stoneId, orderId);
  await db.update(stones).set({ orderId: null, updatedAt: new Date() }).where(eq(stones.id, stoneId));
  await recalcOrder(db, orderId);
  await audit(db, { userId: user.id, entityType: "order", entityId: orderId, action: "stone_detach", diff: { stoneId } });
  revalidatePath(`/zlecenia/${orderId}`);
}

export async function refreshSnapshotAction(orderId: string, _: ActionResult): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("orders.finance");
    const { db } = await getDb();
    await assertOrderAccess(db, user, orderId);
    await refreshOrderSnapshot(db, user.id, orderId);
    revalidatePath(`/zlecenia/${orderId}`);
    return { ok: "Przeliczono według bieżących kursów i cen metali." };
  });
}

export async function deleteOrderAction(orderId: string, _: ActionResult): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("orders.finance");
    const { db } = await getDb();
    await assertOrderAccess(db, user, orderId);
    await softDeleteOrder(db, user.id, orderId);
    revalidatePath("/zlecenia");
    redirect("/zlecenia");
  });
}

const INLINE_DICT = { priority: "priority", goldColor: "gold_color" } as const;
const inlineSchema = z.discriminatedUnion("field", [
  z.object({ field: z.literal("status"), value: statusSchema }),
  z.object({ field: z.literal("priority"), value: z.string().max(64).nullable() }),
  z.object({ field: z.literal("goldColor"), value: z.string().max(64).nullable() }),
  z.object({ field: z.literal("alloy"), value: z.enum(["585", "750", "950"]).nullable() }),
]);

/** Szybka zmiana jednego pola z listy zleceń (status, priorytet, kolor złota, próba). */
export async function updateOrderFieldAction(id: string, field: string, value: string | null): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("orders.write");
    const orderId = z.string().uuid().parse(id);
    const p = inlineSchema.parse({ field, value: value || null });
    const { db } = await getDb();
    await assertOrderAccess(db, user, orderId);
    if (p.field === "status") {
      await setOrderStatus(db, user.id, orderId, p.value);
    } else if (p.field === "alloy") {
      await updateOrder(db, user.id, orderId, { alloy: p.value ? Number(p.value) : null });
    } else {
      if (p.value) {
        const allowed = await dictionaryOptions(db, INLINE_DICT[p.field]);
        if (!allowed.some((o) => o.value === p.value)) return { error: "Nieznana wartość." };
      }
      await updateOrder(db, user.id, orderId, { [p.field]: p.value });
    }
    revalidatePath("/zlecenia");
    revalidatePath(`/zlecenia/${orderId}`);
  });
}

async function assertCostLineInOrder(db: Awaited<ReturnType<typeof getDb>>["db"], lineId: string, orderId: string) {
  const [l] = await db.select({ id: costLines.id }).from(costLines).where(and(eq(costLines.id, lineId), eq(costLines.owner, "order"), eq(costLines.ownerId, orderId)));
  if (!l) throw new ForbiddenError("orders.finance");
}

async function assertStoneInOrder(db: Awaited<ReturnType<typeof getDb>>["db"], stoneId: string, orderId: string) {
  const [s] = await db.select({ id: stones.id }).from(stones).where(and(eq(stones.id, stoneId), eq(stones.orderId, orderId)));
  if (!s) throw new ForbiddenError("orders.write");
}
