import "server-only";
import { and, count, desc, eq, ilike, isNull, ne, or, sql, type SQL } from "drizzle-orm";
import type { Db } from "@/db/client";
import { appraisals, clients, goldBuybacks, serviceTickets, stoneSales, stones, workshopOrders } from "@/db/schema";
import { normalizeName, normalizePhone } from "@/domain/text";
import { audit } from "./audit";
import { like, PAGE_SIZE } from "./common";
import { seesClients, type Subject } from "./auth/policy";
import { assignedTo } from "./order-access";

export type ClientInput = {
  type: "b2c" | "b2b";
  name: string;
  email: string | null;
  phone: string | null;
  taxId: string | null;
  source: string | null;
  marketingConsent: boolean;
  notes: string | null;
};

/** ordersOwner: pracownik z „własnymi zleceniami” – liczniki tylko z jego zleceń. */
export async function listClients(db: Db, f: { q?: string; type?: string; page: number; ordersOwner?: string }) {
  const where: SQL[] = [isNull(clients.deletedAt)];
  if (f.q) {
    const p = like(f.q);
    where.push(or(ilike(clients.name, p), ilike(clients.email, p), ilike(clients.phone, p), ilike(clients.taxId, p))!);
  }
  if (f.type === "b2b" || f.type === "b2c") where.push(eq(clients.type, f.type));
  const cond = and(...where);
  const orderCount = db
    .select({ clientId: workshopOrders.clientId, n: count().as("n"), revenue: sql<string>`coalesce(sum(${workshopOrders.revenueNet}),0)`.as("revenue") })
    .from(workshopOrders)
    .where(and(isNull(workshopOrders.deletedAt), f.ordersOwner ? assignedTo(f.ordersOwner) : undefined))
    .groupBy(workshopOrders.clientId)
    .as("oc");
  const rows = await db
    .select({ client: clients, orders: orderCount.n, revenue: orderCount.revenue })
    .from(clients)
    .leftJoin(orderCount, eq(orderCount.clientId, clients.id))
    .where(cond)
    .orderBy(clients.name)
    .limit(PAGE_SIZE)
    .offset((f.page - 1) * PAGE_SIZE);
  const [{ total }] = await db.select({ total: count() }).from(clients).where(cond);
  return { rows, total };
}

export async function getClient(db: Db, id: string) {
  const [c] = await db.select().from(clients).where(and(eq(clients.id, id), isNull(clients.deletedAt)));
  return c ?? null;
}

/** Możliwe duplikaty: ta sama nazwa (znormalizowana), e-mail lub telefon (FR-01). */
export async function findDuplicates(db: Db, input: Pick<ClientInput, "name" | "email" | "phone">, excludeId?: string) {
  const conds: SQL[] = [eq(clients.normalizedName, normalizeName(input.name))];
  if (input.email) conds.push(eq(sql`lower(${clients.email})`, input.email.toLowerCase()));
  const phone = normalizePhone(input.phone);
  if (phone) conds.push(sql`regexp_replace(coalesce(${clients.phone},''), '\\D', '', 'g') like ${"%" + phone}`);
  const rows = await db
    .select({ id: clients.id, name: clients.name, email: clients.email, phone: clients.phone })
    .from(clients)
    .where(and(isNull(clients.deletedAt), or(...conds), excludeId ? ne(clients.id, excludeId) : undefined))
    .limit(5);
  return rows;
}

export async function createClient(db: Db, userId: string, input: ClientInput) {
  const [c] = await db
    .insert(clients)
    .values({ ...input, email: input.email?.toLowerCase() ?? null, normalizedName: normalizeName(input.name) })
    .returning();
  await audit(db, { userId, entityType: "client", entityId: c.id, action: "create", after: c });
  return c;
}

export async function updateClient(db: Db, userId: string, id: string, input: ClientInput) {
  const before = await getClient(db, id);
  if (!before) throw new Error("Nie znaleziono klienta.");
  if (before.anonymizedAt) throw new Error("Klient został zanonimizowany – edycja niemożliwa.");
  const [after] = await db
    .update(clients)
    .set({ ...input, email: input.email?.toLowerCase() ?? null, normalizedName: normalizeName(input.name), updatedAt: new Date() })
    .where(eq(clients.id, id))
    .returning();
  await audit(db, { userId, entityType: "client", entityId: id, action: "update", before, after });
  return after;
}

/** RODO: usunięcie danych osobowych z zachowaniem powiązań finansowych (NFR-07). */
export async function anonymizeClient(db: Db, userId: string, id: string) {
  const before = await getClient(db, id);
  if (!before) throw new Error("Nie znaleziono klienta.");
  const label = `Klient zanonimizowany ${id.slice(0, 8)}`;
  await db
    .update(clients)
    .set({
      name: label,
      normalizedName: normalizeName(label),
      email: null,
      phone: null,
      taxId: before.type === "b2b" ? before.taxId : null,
      notes: null,
      source: null,
      marketingConsent: false,
      importSource: null,
      anonymizedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(clients.id, id));
  await audit(db, { userId, entityType: "client", entityId: id, action: "anonymize", diff: { anonymized: true } });
}

/** Wszystko, co dotyczy klienta (FR-02). */
export async function clientActivity(db: Db, id: string, ordersOwner?: string) {
  const [orders, sales, apps, tickets, buybacks] = await Promise.all([
    db
      .select()
      .from(workshopOrders)
      .where(and(eq(workshopOrders.clientId, id), isNull(workshopOrders.deletedAt), ordersOwner ? assignedTo(ordersOwner) : undefined))
      .orderBy(desc(workshopOrders.orderDate)),
    db
      .select({ sale: stoneSales, stone: stones })
      .from(stoneSales)
      .innerJoin(stones, eq(stones.id, stoneSales.stoneId))
      .where(eq(stoneSales.clientId, id))
      .orderBy(desc(stoneSales.saleDate)),
    db.select().from(appraisals).where(and(eq(appraisals.clientId, id), isNull(appraisals.deletedAt))).orderBy(desc(appraisals.appraisalDate)),
    db.select().from(serviceTickets).where(and(eq(serviceTickets.clientId, id), isNull(serviceTickets.deletedAt))).orderBy(desc(serviceTickets.receivedAt)),
    db.select().from(goldBuybacks).where(eq(goldBuybacks.clientId, id)).orderBy(desc(goldBuybacks.buybackDate)),
  ]);
  return { orders, sales, appraisals: apps, tickets, buybacks };
}

/** Dla list wyboru klienta w formularzach. */
/** Lista klientów do wyboru – tylko z dostępem do „Klienci i leady”; bez niego null (pole „Klient” ukryte). */
export async function clientOptions(db: Db, user: Subject) {
  if (!seesClients(user)) return null;
  const rows = await db
    .select({ id: clients.id, name: clients.name, email: clients.email })
    .from(clients)
    .where(isNull(clients.deletedAt))
    .orderBy(clients.name);
  return rows.map((r) => ({ value: r.id, label: r.email ? `${r.name} (${r.email})` : r.name }));
}

/** Eksport danych klienta (prawo dostępu RODO). */
export async function exportClientData(db: Db, id: string, ordersOwner?: string) {
  const client = await getClient(db, id);
  if (!client) return null;
  return { client, ...(await clientActivity(db, id, ordersOwner)) };
}
