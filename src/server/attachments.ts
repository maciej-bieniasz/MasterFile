import "server-only";
import { and, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { attachments } from "@/db/schema";
import { audit } from "./audit";
import { ALLOWED_MIME, MAX_UPLOAD, newKey, storage } from "./storage";

export async function saveUpload(
  db: Db,
  userId: string,
  entityType: string,
  entityId: string,
  file: File,
  visibility: "internal" | "contractor" = "internal",
) {
  if (!file || file.size === 0) throw new Error("Nie wybrano pliku.");
  if (file.size > MAX_UPLOAD) throw new Error("Plik jest za duży (maks. 15 MB).");
  const mime = file.type || "application/octet-stream";
  if (!ALLOWED_MIME.test(mime) && !/\.(stl|3dm|obj)$/i.test(file.name)) throw new Error("Niedozwolony typ pliku (zdjęcia, PDF, STL).");
  const key = newKey(entityType, entityId, file.name);
  await storage().put(key, Buffer.from(await file.arrayBuffer()), mime);
  const [row] = await db
    .insert(attachments)
    .values({ entityType, entityId, storageKey: key, filename: file.name, mime, size: file.size, visibility, uploadedBy: userId })
    .returning();
  await audit(db, { userId, entityType, entityId, action: "file_add", diff: { filename: file.name, visibility } });
  return row;
}

export async function deleteAttachment(db: Db, userId: string, id: string) {
  const [row] = await db.delete(attachments).where(eq(attachments.id, id)).returning();
  if (!row) return null;
  await storage().remove(row.storageKey).catch(() => undefined);
  await audit(db, { userId, entityType: row.entityType, entityId: row.entityId, action: "file_remove", diff: { filename: row.filename } });
  return row;
}

export async function getAttachment(db: Db, id: string) {
  const [row] = await db.select().from(attachments).where(and(eq(attachments.id, id)));
  return row ?? null;
}
