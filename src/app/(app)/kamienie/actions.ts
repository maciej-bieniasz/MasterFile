"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { suppliers } from "@/db/schema";
import type { ActionResult } from "@/components/action-form";
import { netFromGross } from "@/domain/decimal";
import { STONE_CATEGORIES } from "@/domain/pricing";
import { parseStoneDescription } from "@/domain/text";
import { todayIso } from "@/domain/workflow";
import { assertPermission } from "@/server/auth/dal";
import { checkbox, formObject, optDate, optDecimal, optText, optUuid, parseForm, reqDecimal, runAction, optVatRate } from "@/server/forms";
import { fxRateOn } from "@/server/market/service";
import { seesClients } from "@/server/auth/policy";
import {
  addStoneToPurchase,
  allocatePurchaseCost,
  createPurchase,
  createStandaloneStone,
  deleteSale,
  sellStone,
  softDeletePurchase,
  softDeleteStone,
  updatePurchase,
  updateStone,
  type PurchaseInput,
  type StoneInput,
} from "@/server/stones";

const stoneSchema = z.object({
  kind: z.enum(STONE_CATEGORIES),
  shape: optText,
  carat: optDecimal,
  pieces: optDecimal.transform((v) => (v ? Math.max(1, Math.round(Number(v))) : 1)),
  color: optText,
  clarity: optText,
  cut: optText,
  polishSymmetry: optText,
  fluorescence: optText,
  measurements: optText,
  lab: optText,
  certificateNo: optText,
  description: optText,
  purpose: z.enum(["sale", "order", "internal", "return", "cancelled", "replacement"]),
  location: z.enum(["in_transit", "safe", "workshop", "contractor", "client", "sold", "returned"]),
  clientOwned: checkbox,
});

/** Parametry kamienia z formularza (z prefiksem pól) uzupełnione o wartości odczytane z opisu. */
function stoneFrom(fd: FormData, prefix = ""): { data: StoneInput } | { error: string } {
  const raw = formObject(fd);
  const obj = Object.fromEntries(
    Object.entries(raw)
      .filter(([k]) => k.startsWith(prefix))
      .map(([k, v]) => [k.slice(prefix.length), v]),
  );
  const r = stoneSchema.safeParse(obj);
  if (!r.success) return { error: r.error.issues.map((i) => i.message).join(" · ") };
  const { polishSymmetry, ...d } = r.data;
  const parsed = parseStoneDescription(d.description);
  const [polish, symmetry] = (polishSymmetry ?? "").split("/").map((x) => x.trim() || null);
  return {
    data: {
      ...d,
      shape: d.shape ?? parsed.shape ?? null,
      carat: d.carat ?? parsed.carat ?? null,
      color: d.color ?? parsed.color ?? null,
      clarity: d.clarity ?? parsed.clarity ?? null,
      lab: d.lab ?? parsed.lab ?? null,
      polish: polish ?? null,
      symmetry: symmetry ?? null,
    },
  };
}

const purchaseSchema = z.object({
  supplierId: optUuid,
  supplierOrderNo: optText,
  purchaseDate: optDate,
  currency: z.enum(["PLN", "USD", "EUR"]),
  price: reqDecimal("Cena"),
  shippingFee: optDecimal,
  fxRate: optDecimal,
  paymentStatus: z.enum(["to_pay", "settling", "paid"]).nullable().catch(null),
  paymentAccount: optText,
  deliveryStatus: z
    .enum(["awaiting_delivery", "preparing", "awaiting_shipping", "to_hand_over", "on_hold", "done", "returned", "cancelled", "replacement"])
    .nullable()
    .catch(null),
  settlementCode: optText,
  documents: optText,
  notes: optText,
});

async function purchaseFrom(fd: FormData): Promise<{ data: PurchaseInput } | { error: string }> {
  const p = parseForm(purchaseSchema, fd);
  if ("error" in p) return p;
  const d = p.data;
  const { db } = await getDb();
  const date = d.purchaseDate ?? todayIso();
  let shippingFee = d.shippingFee;
  if (shippingFee === null && d.supplierId) {
    const [s] = await db.select().from(suppliers).where(eq(suppliers.id, d.supplierId));
    shippingFee = s?.defaultShippingFee ?? null;
  }
  let fxRate = d.fxRate;
  let fxSource: PurchaseInput["fxSource"] = "manual";
  if (!fxRate) {
    const r = await fxRateOn(db, d.currency, date);
    if (!r) return { error: `Brak kursu ${d.currency} na ${date}. Wpisz kurs ręcznie albo pobierz kursy NBP.` };
    fxRate = r.value;
    fxSource = d.currency === "PLN" ? "manual" : r.source;
  }
  return {
    data: {
      ...d,
      purchaseDate: date,
      shippingFee: shippingFee ?? "0",
      fxRate,
      fxSource,
      documents: (d.documents ?? "")
        .split(/[,;\n]/)
        .map((x) => x.trim())
        .filter(Boolean)
        .map((number) => ({ type: /^pro/i.test(number) ? "proforma" : "invoice", number })),
    },
  };
}

export async function savePurchaseAction(id: string | null, _: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("stones.write");
    const p = await purchaseFrom(fd);
    if ("error" in p) return p;
    const { db } = await getDb();
    if (id) {
      await updatePurchase(db, user.id, id, p.data);
      revalidatePath(`/zakupy/${id}`);
      return { ok: "Zapisano zakup." };
    }
    const s = stoneFrom(fd, "stone_");
    if ("error" in s) return s;
    const created = await createPurchase(db, user.id, p.data, s.data);
    revalidatePath("/zakupy");
    redirect(`/zakupy/${created.id}`);
  });
}

export async function addStoneToPurchaseAction(purchaseId: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("stones.write");
    const s = stoneFrom(fd);
    if ("error" in s) return s;
    const { db } = await getDb();
    await addStoneToPurchase(db, user.id, purchaseId, s.data);
    revalidatePath(`/zakupy/${purchaseId}`);
    return { ok: "Dodano kamień. Koszt zakupu rozdzielono wg masy." };
  });
}

export async function reallocateAction(purchaseId: string) {
  await assertPermission("stones.write");
  const { db } = await getDb();
  await allocatePurchaseCost(db, purchaseId);
  revalidatePath(`/zakupy/${purchaseId}`);
}

export async function saveStoneAction(id: string | null, _: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("stones.write");
    const s = stoneFrom(fd);
    if ("error" in s) return s;
    const cost = optDecimal.safeParse(fd.get("costPln"));
    const { db } = await getDb();
    if (id) {
      await updateStone(db, user.id, id, s.data);
      revalidatePath(`/kamienie/${id}`);
      return { ok: "Zapisano." };
    }
    const created = await createStandaloneStone(db, user.id, s.data, cost.success ? cost.data : null);
    revalidatePath("/kamienie");
    redirect(`/kamienie/${created.id}`);
  });
}

const saleSchema = z.object({
  clientId: optUuid,
  saleDate: optDate,
  revenueNet: optDecimal,
  revenueGross: optDecimal,
  vatRate: optVatRate,
  settlementCode: optText,
  invoiceNo: optText,
});

export async function sellStoneAction(stoneId: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("stones.write");
    const p = parseForm(saleSchema, fd);
    if ("error" in p) return p;
    const { revenueGross, ...d } = p.data;
    const revenueNet = d.revenueNet ?? netFromGross(revenueGross, d.vatRate);
    if (!revenueNet) return { error: "Podaj przychód netto albo brutto." };
    const { db } = await getDb();
    await sellStone(db, user.id, stoneId, { ...d, clientId: seesClients(user) ? d.clientId : null, saleDate: d.saleDate ?? todayIso(), revenueNet });
    revalidatePath(`/kamienie/${stoneId}`);
    return { ok: "Zapisano sprzedaż." };
  });
}

export async function deleteSaleAction(stoneId: string, saleId: string) {
  const user = await assertPermission("stones.write");
  const { db } = await getDb();
  await deleteSale(db, user.id, saleId);
  revalidatePath(`/kamienie/${stoneId}`);
}

export async function deleteStoneAction(id: string, _: ActionResult): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("stones.write");
    const { db } = await getDb();
    await softDeleteStone(db, user.id, id);
    redirect("/kamienie");
  });
}

export async function deletePurchaseAction(id: string, _: ActionResult): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("stones.write");
    const { db } = await getDb();
    await softDeletePurchase(db, user.id, id);
    redirect("/zakupy");
  });
}
