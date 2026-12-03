"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { contractors, suppliers } from "@/db/schema";
import type { ActionResult } from "@/components/action-form";
import { audit } from "@/server/audit";
import { assertPermission } from "@/server/auth/dal";
import { checkbox, optDecimal, optText, parseForm, reqText, runAction } from "@/server/forms";

const supplierSchema = z.object({
  name: reqText("Nazwa"),
  defaultCurrency: z.enum(["PLN", "USD", "EUR"]),
  defaultShippingFee: optDecimal,
  notes: optText,
});

export async function saveSupplierAction(id: string | null, _: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("dictionaries.write");
    const p = parseForm(supplierSchema, fd);
    if ("error" in p) return { error: p.error };
    const { db } = await getDb();
    if (id) {
      const [before] = await db.select().from(suppliers).where(eq(suppliers.id, id));
      const [after] = await db.update(suppliers).set({ ...p.data, updatedAt: new Date() }).where(eq(suppliers.id, id)).returning();
      await audit(db, { userId: user.id, entityType: "supplier", entityId: id, action: "update", before, after });
      revalidatePath("/dostawcy");
      return { ok: "Zapisano." };
    }
    const [s] = await db.insert(suppliers).values(p.data).returning();
    await audit(db, { userId: user.id, entityType: "supplier", entityId: s.id, action: "create", after: s });
    revalidatePath("/dostawcy");
    return { ok: `Dodano dostawcę ${s.name}.` };
  });
}

const contractorSchema = z.object({
  name: reqText("Nazwa"),
  specialties: z.array(z.string()).optional().default([]),
  contact: optText,
  ratesNote: optText,
  active: checkbox,
});

export async function saveContractorAction(id: string | null, _: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("dictionaries.write");
    const p = parseForm(contractorSchema, fd);
    if ("error" in p) return { error: p.error };
    const { ratesNote, ...rest } = p.data;
    const values = { ...rest, rates: ratesNote ? { note: ratesNote } : null };
    const { db } = await getDb();
    if (id) {
      const [before] = await db.select().from(contractors).where(eq(contractors.id, id));
      const [after] = await db.update(contractors).set({ ...values, updatedAt: new Date() }).where(eq(contractors.id, id)).returning();
      await audit(db, { userId: user.id, entityType: "contractor", entityId: id, action: "update", before, after });
      revalidatePath("/podwykonawcy");
      return { ok: "Zapisano." };
    }
    const [c] = await db.insert(contractors).values(values).returning();
    await audit(db, { userId: user.id, entityType: "contractor", entityId: c.id, action: "create", after: c });
    revalidatePath("/podwykonawcy");
    redirect(`/podwykonawcy/${c.id}`);
  });
}
