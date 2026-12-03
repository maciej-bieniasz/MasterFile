import { getDb } from "@/db/client";
import { todayIso } from "@/domain/workflow";
import { audit } from "@/server/audit";
import { currentUser } from "@/server/auth/dal";
import { canExport } from "@/server/auth/policy";
import { exportClientData } from "@/server/clients";
import { fileResponse } from "@/server/export";
import { ordersOwnerFilter } from "@/server/order-access";

/** Eksport wszystkich danych klienta (prawo dostępu, RODO art. 15). */
export async function GET(_req: Request, ctx: RouteContext<"/api/eksport/klient/[id]">) {
  const { id } = await ctx.params;
  const user = await currentUser();
  if (!user || !canExport(user, "klient")) return new Response("Brak dostępu", { status: 403 });
  const { db } = await getDb();
  const data = await exportClientData(db, id, ordersOwnerFilter(user));
  if (!data) return new Response("Nie znaleziono", { status: 404 });
  await audit(db, { userId: user.id, entityType: "client", entityId: id, action: "export" });
  return fileResponse(JSON.stringify(data, null, 2), `klient-${id.slice(0, 8)}-${todayIso()}.json`, "json");
}
