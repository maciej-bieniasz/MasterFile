"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/components/action-form";
import { getDb } from "@/db/client";
import { deleteAttachment, saveUpload } from "@/server/attachments";
import { assertPermission } from "@/server/auth/dal";
import type { Action } from "@/server/auth/policy";
import { runAction } from "@/server/forms";

/** Uprawnienie do zapisu plików danej encji. */
const WRITE: Record<string, Action> = {
  order: "orders.write",
  stone: "stones.write",
  purchase: "stones.write",
  product: "products.write",
  appraisal: "appraisals.write",
  service: "service.write",
  client: "clients.write",
};

const PATHS: Record<string, string> = {
  order: "/zlecenia",
  stone: "/kamienie",
  purchase: "/zakupy",
  product: "/produkty",
  appraisal: "/ekspertyzy",
  service: "/serwis",
  client: "/klienci",
};

export async function uploadAction(entityType: string, entityId: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const perm = WRITE[entityType];
    if (!perm) return { error: "Nieobsługiwany typ." };
    const user = await assertPermission(perm);
    const { db } = await getDb();
    const files = fd.getAll("file").filter((f): f is File => f instanceof File && f.size > 0);
    if (!files.length) return { error: "Nie wybrano pliku." };
    const visibility = fd.get("visibility") === "contractor" ? "contractor" : "internal";
    for (const f of files) await saveUpload(db, user.id, entityType, entityId, f, visibility);
    revalidatePath(`${PATHS[entityType]}/${entityId}`);
    return { ok: `Dodano plików: ${files.length}.` };
  });
}

export async function deleteFileAction(entityType: string, entityId: string, fileId: string) {
  const user = await assertPermission(WRITE[entityType] ?? "users.manage");
  const { db } = await getDb();
  await deleteAttachment(db, user.id, fileId);
  revalidatePath(`${PATHS[entityType]}/${entityId}`);
}
