import { and, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { orderStages } from "@/db/schema";
import { getAttachment } from "@/server/attachments";
import { currentUser } from "@/server/auth/dal";
import { can, type Action } from "@/server/auth/policy";
import { storage } from "@/server/storage";
import { hasOrderAccess } from "@/server/order-access";

const READ: Record<string, Action> = {
  order: "orders.read",
  stone: "stones.read",
  purchase: "stones.read",
  product: "products.read",
  appraisal: "appraisals.read",
  service: "service.read",
  client: "clients.read",
};

export async function GET(_req: Request, ctx: RouteContext<"/api/pliki/[id]">) {
  const { id } = await ctx.params;
  const user = await currentUser();
  if (!user) return new Response("Wymagane logowanie", { status: 401 });
  const { db } = await getDb();
  const file = await getAttachment(db, id);
  if (!file) return new Response("Nie znaleziono", { status: 404 });

  let allowed = can(user, READ[file.entityType] ?? "users.manage");
  // Pracownik z „własnymi zleceniami”: pliki tylko z jego zleceń.
  if (allowed && file.entityType === "order") allowed = await hasOrderAccess(db, user, file.entityId);
  if (!allowed && user.role === "contractor" && user.contractorId && file.entityType === "order") {
    // Podwykonawca: tylko pliki oznaczone dla podwykonawców, w zleceniach z jego etapem.
    const [st] = await db
      .select({ id: orderStages.id })
      .from(orderStages)
      .where(and(eq(orderStages.orderId, file.entityId), eq(orderStages.contractorId, user.contractorId)))
      .limit(1);
    allowed = Boolean(st) && file.visibility === "contractor";
  }
  if (!allowed) return new Response("Brak dostępu", { status: 403 });

  const body = await storage().get(file.storageKey);
  const inline = /^(image\/|application\/pdf)/.test(file.mime);
  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": file.mime,
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(file.filename)}`,
      "Cache-Control": "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
