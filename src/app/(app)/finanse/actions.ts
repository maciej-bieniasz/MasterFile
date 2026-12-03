"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import type { ActionResult } from "@/components/action-form";
import { assertPermission } from "@/server/auth/dal";
import { addFixedCost, addManualPnl, copyRecurring, deleteFixedCost } from "@/server/finance";
import { checkbox, optDecimal, optText, parseForm, reqDecimal, reqText, runAction } from "@/server/forms";

const month = z.string().regex(/^\d{4}-\d{2}$/, "Wybierz miesiąc").transform((m) => `${m}-01`);

const costSchema = z.object({
  month,
  category: reqText("Kategoria"),
  amountNet: reqDecimal("Kwota"),
  vatRate: optDecimal,
  description: optText,
  recurring: checkbox,
  repeatMonths: optDecimal.transform((v) => (v ? Math.min(24, Math.max(1, Number(v))) : 1)),
});

export async function addFixedCostAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("finance.write");
    const p = parseForm(costSchema, fd);
    if ("error" in p) return p;
    const { db } = await getDb();
    await addFixedCost(db, user.id, p.data);
    revalidatePath("/finanse");
    return { ok: p.data.repeatMonths > 1 ? `Dodano koszt na ${p.data.repeatMonths} mies.` : "Dodano koszt." };
  });
}

export async function deleteFixedCostAction(id: string) {
  const user = await assertPermission("finance.write");
  const { db } = await getDb();
  await deleteFixedCost(db, user.id, id);
  revalidatePath("/finanse/koszty");
}

export async function copyRecurringAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("finance.write");
    const p = parseForm(z.object({ from: month, to: month }), fd);
    if ("error" in p) return p;
    const { db } = await getDb();
    const n = await copyRecurring(db, user.id, p.data.from, p.data.to);
    revalidatePath("/finanse/koszty");
    return n ? { ok: `Skopiowano ${n} kosztów cyklicznych.` } : { error: "Brak kosztów cyklicznych w miesiącu źródłowym." };
  });
}

const manualSchema = z.object({
  month,
  kind: z.enum(["revenue", "cost"]),
  stream: optText.transform((v) => v ?? "other"),
  amountNet: reqDecimal("Kwota"),
  description: optText,
});

export async function addManualPnlAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("finance.write");
    const p = parseForm(manualSchema, fd);
    if ("error" in p) return p;
    const { db } = await getDb();
    await addManualPnl(db, user.id, p.data);
    revalidatePath("/finanse/pnl");
    return { ok: "Dodano wpis." };
  });
}
