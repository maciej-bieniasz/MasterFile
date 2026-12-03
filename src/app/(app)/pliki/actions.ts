"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/components/action-form";
import { getDb } from "@/db/client";
import { deleteAttachment, saveUpload } from "@/server/attachments";
import { assertPermission } from "@/server/auth/dal";
import type { Action } from "@/server/auth/policy";
import { runAction } from "@/server/forms";
import { assertOrderAccess } from "@/server/order-access";
import { getAttachment } from "@/server/attachments";
import { ForbiddenError } from "@/server/auth/policy";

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
    if (entityType === "order") await assertOrderAccess(db, user, entityId);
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
  // Plik musi należeć do wskazanego rekordu (uprawnienie sprawdzane dla typu z żądania).
  const file = await getAttachment(db, fileId);
  if (!file || file.entityType !== entityType || file.entityId !== entityId) throw new ForbiddenError("files");
  if (entityType === "order") await assertOrderAccess(db, user, entityId);
  await deleteAttachment(db, user.id, fileId);
  revalidatePath(`${PATHS[entityType]}/${entityId}`);
}
