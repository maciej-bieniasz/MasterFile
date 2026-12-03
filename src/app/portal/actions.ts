"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import type { ActionResult } from "@/components/action-form";
import { assertPermission } from "@/server/auth/dal";
import { optDecimal, optText, parseForm, runAction } from "@/server/forms";
import { contractorSaveWeights, contractorUpdateStage, contractorUpload } from "@/server/portal";

async function contractor() {
  const user = await assertPermission("portal.use");
  if (!user.contractorId) throw new Error("Konto nie jest powiązane z podwykonawcą. Skontaktuj się z pracownią.");
  return { user, contractorId: user.contractorId };
}

const stageSchema = z.object({ status: z.enum(["todo", "in_progress", "done", "blocked"]), note: optText });

export async function portalStageAction(orderId: string, stageId: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { user, contractorId } = await contractor();
    const p = parseForm(stageSchema, fd);
    if ("error" in p) return p;
    const { db } = await getDb();
    await contractorUpdateStage(db, user.id, contractorId, stageId, p.data.status, p.data.note);
    revalidatePath(`/portal/${orderId}`);
    revalidatePath("/portal");
    return { ok: "Zapisano." };
  });
}

const weightsSchema = z.object({ castingGrams: optDecimal, finishedGrams: optDecimal, weightNote: optText });

export async function portalWeightsAction(orderId: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { user, contractorId } = await contractor();
    const p = parseForm(weightsSchema, fd);
    if ("error" in p) return p;
    const { db } = await getDb();
    await contractorSaveWeights(db, user.id, contractorId, orderId, p.data);
    revalidatePath(`/portal/${orderId}`);
    return { ok: "Zapisano masy." };
  });
}

export async function portalUploadAction(orderId: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { user, contractorId } = await contractor();
    const files = fd.getAll("file").filter((f): f is File => f instanceof File && f.size > 0);
    if (!files.length) return { error: "Nie wybrano pliku." };
    const { db } = await getDb();
    await contractorUpload(db, user.id, contractorId, orderId, files);
    revalidatePath(`/portal/${orderId}`);
    return { ok: `Wysłano plików: ${files.length}.` };
  });
}
