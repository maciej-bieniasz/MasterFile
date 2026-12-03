import "server-only";
import { and, count, desc, eq, ilike, isNull, or, sql, type SQL } from "drizzle-orm";
import type { Db } from "@/db/client";
import { appraisals, attachments, clients, goldBuybacks, leads, serviceTickets } from "@/db/schema";
import { appraise, type AppraisalFactor } from "@/domain/pricing";
import { dec } from "@/domain/decimal";
import { audit } from "./audit";
import { like, PAGE_SIZE } from "./common";
import { createClient } from "./clients";
import { currentSnapshot, loadSnapshot, persistSnapshot } from "./market/service";

/* ------------------------------ Ekspertyzy ------------------------------ */

export type AppraisalInputs = {
  stonesUsd: string;
  gold585Grams: string;
  gold750Grams: string;
  platinum950Grams: string;
  labour: string;
  /** Marża w procentach. */
  marginPct: string;
  /** Korekty w procentach. */
  adjustments: Partial<Record<AppraisalFactor, string>>;
  stonesDescription: string | null;
};

export async function nextAppraisalNumber(db: Db, year: number) {
  const prefix = `EK-${year}-`;
  const [r] = await db.select({ max: sql<string | null>`max(${appraisals.number})` }).from(appraisals).where(ilike(appraisals.number, `${prefix}%`));
  const last = r?.max ? Number(r.max.slice(prefix.length)) || 0 : 0;
  return `${prefix}${String(last + 1).padStart(4, "0")}`;
}

export async function computeAppraisal(db: Db, inputs: AppraisalInputs, snapshotId?: string | null) {
  const ctx = snapshotId ? await loadSnapshot(db, snapshotId) : null;
  const { snapshot, settings } = ctx ?? (await currentSnapshot(db));
  return appraise(
    {
      stonesUsd: inputs.stonesUsd,
      gold585Grams: inputs.gold585Grams,
      gold750Grams: inputs.gold750Grams,
      platinum950Grams: inputs.platinum950Grams,
      labour: inputs.labour,
      margin: dec(inputs.marginPct || 0).div(100).toString(),
      adjustments: Object.fromEntries(Object.entries(inputs.adjustments).map(([k, v]) => [k, dec(v ?? 0).div(100).toString()])),
    },
    snapshot,
    settings,
  );
}

export function serializeAppraisal(r: Awaited<ReturnType<typeof computeAppraisal>>) {
  return {
    stonesValue: r.stonesValue.toFixed(2),
    metalValue: r.metalValue.toFixed(2),
    baseValue: r.baseValue.toFixed(2),
    adjustmentsValue: r.adjustmentsValue.toFixed(2),
    marketValue: r.marketValue.toFixed(2),
    commissionValue: r.commissionValue.toFixed(2),
    pawnMin: r.pawnValueRange[0].toFixed(2),
    pawnMax: r.pawnValueRange[1].toFixed(2),
    replacementValue: r.replacementValue.toFixed(2),
  };
}
export type AppraisalResultJson = ReturnType<typeof serializeAppraisal>;

/** showClient: nazwa klienta i szukanie po niej tylko jawnie (seesClients); domyślnie ukryte. */
export async function listAppraisals(db: Db, f: { q?: string; page: number; showClient?: boolean }) {
  const where: SQL[] = [isNull(appraisals.deletedAt)];
  if (f.q) {
    const p = like(f.q);
    where.push(or(ilike(appraisals.number, p), ilike(appraisals.description, p), ...(f.showClient ? [ilike(clients.name, p)] : []))!);
  }
  const cond = and(...where);
  const rows = await db
    .select({ a: appraisals, client: f.showClient ? clients.name : sql<string | null>`null` })
    .from(appraisals)
    .leftJoin(clients, eq(clients.id, appraisals.clientId))
    .where(cond)
    .orderBy(desc(appraisals.appraisalDate), desc(appraisals.number))
    .limit(PAGE_SIZE)
    .offset((f.page - 1) * PAGE_SIZE);
  const [{ total }] = await db.select({ total: count() }).from(appraisals).leftJoin(clients, eq(clients.id, appraisals.clientId)).where(cond);
  return { rows, total };
}

export async function getAppraisal(db: Db, id: string, opts: { client: boolean } = { client: false }) {
  const [found] = await db
    .select({ a: appraisals, client: clients })
    .from(appraisals)
    .leftJoin(clients, eq(clients.id, appraisals.clientId))
    .where(and(eq(appraisals.id, id), isNull(appraisals.deletedAt)));
  if (!found) return null;
  const row = opts.client ? found : { ...found, client: null };
  const files = await db.select().from(attachments).where(and(eq(attachments.entityType, "appraisal"), eq(attachments.entityId, id)));
  const snap = row.a.snapshotId ? await loadSnapshot(db, row.a.snapshotId) : null;
  return { ...row, files, snapshot: snap };
}

export type AppraisalRecordInput = {
  /** undefined = bez zmiany (osoba bez dostępu do klientów). */
  clientId: string | null | undefined;
  appraisalDate: string;
  itemType: string | null;
  description: string | null;
  inputs: AppraisalInputs;
  finalValue: string | null;
  finalValueReason: string | null;
  fee: string | null;
};

export async function saveAppraisal(db: Db, userId: string, id: string | null, input: AppraisalRecordInput, opts: { recalc?: boolean } = {}) {
  if (!id) {
    const snap = await persistSnapshot(db);
    const result = serializeAppraisal(await computeAppraisal(db, input.inputs, snap.id));
    const number = await nextAppraisalNumber(db, Number(input.appraisalDate.slice(0, 4)));
    const [a] = await db
      .insert(appraisals)
      .values({ ...input, number, result, snapshotId: snap.id, finalValue: input.finalValue ?? dec(result.marketValue).div(10).round().mul(10).toFixed(0) })
      .returning();
    await audit(db, { userId, entityType: "appraisal", entityId: a.id, action: "create", after: a });
    return a;
  }
  const [before] = await db.select().from(appraisals).where(eq(appraisals.id, id));
  const snapshotId = opts.recalc ? (await persistSnapshot(db)).id : before.snapshotId;
  const result = serializeAppraisal(await computeAppraisal(db, input.inputs, snapshotId));
  const [after] = await db.update(appraisals).set({ ...input, result, snapshotId, updatedAt: new Date() }).where(eq(appraisals.id, id)).returning();
  await audit(db, { userId, entityType: "appraisal", entityId: id, action: "update", before, after });
  return after;
}

/* -------------------------------- Serwis -------------------------------- */

export type TicketInput = {
  /** undefined = bez zmiany (osoba bez dostępu do klientów). */
  clientId: string | null | undefined;
  serviceType: string;
  item: string | null;
  priority: string | null;
  status: (typeof serviceTickets.$inferSelect)["status"];
  receivedAt: string | null;
  deadline: string | null;
  revenueNet: string | null;
  payout: string | null;
  notes: string | null;
};

export async function listTickets(db: Db, f: { q?: string; status?: string; type?: string; page: number; showClient?: boolean }) {
  const where: SQL[] = [isNull(serviceTickets.deletedAt)];
  if (f.q) {
    const p = like(f.q);
    where.push(or(ilike(serviceTickets.item, p), ilike(serviceTickets.notes, p), ...(f.showClient ? [ilike(clients.name, p)] : []))!);
  }
  if (f.status) where.push(eq(serviceTickets.status, f.status as TicketInput["status"]));
  if (f.type) where.push(eq(serviceTickets.serviceType, f.type));
  const cond = and(...where);
  const rows = await db
    .select({ t: serviceTickets, client: f.showClient ? clients.name : sql<string | null>`null` })
    .from(serviceTickets)
    .leftJoin(clients, eq(clients.id, serviceTickets.clientId))
    .where(cond)
    .orderBy(desc(serviceTickets.receivedAt), desc(serviceTickets.createdAt))
    .limit(PAGE_SIZE)
    .offset((f.page - 1) * PAGE_SIZE);
  const [{ total }] = await db.select({ total: count() }).from(serviceTickets).leftJoin(clients, eq(clients.id, serviceTickets.clientId)).where(cond);
  return { rows, total };
}

export async function getTicket(db: Db, id: string, opts: { client: boolean } = { client: false }) {
  const [found] = await db
    .select({ t: serviceTickets, client: clients })
    .from(serviceTickets)
    .leftJoin(clients, eq(clients.id, serviceTickets.clientId))
    .where(and(eq(serviceTickets.id, id), isNull(serviceTickets.deletedAt)));
  if (!found) return null;
  const row = opts.client ? found : { ...found, client: null };
  const files = await db.select().from(attachments).where(and(eq(attachments.entityType, "service"), eq(attachments.entityId, id)));
  return { ...row, files };
}

export async function saveTicket(db: Db, userId: string, id: string | null, input: TicketInput) {
  if (!id) {
    const [t] = await db.insert(serviceTickets).values(input).returning();
    await audit(db, { userId, entityType: "service", entityId: t.id, action: "create", after: t });
    return t;
  }
  const [before] = await db.select().from(serviceTickets).where(eq(serviceTickets.id, id));
  const [after] = await db.update(serviceTickets).set({ ...input, updatedAt: new Date() }).where(eq(serviceTickets.id, id)).returning();
  await audit(db, { userId, entityType: "service", entityId: id, action: "update", before, after });
  return after;
}

/* --------------------------------- Skup --------------------------------- */

export async function listBuybacks(db: Db, page: number, opts: { showClient?: boolean } = {}) {
  const rows = await db
    .select({ b: goldBuybacks, client: opts.showClient ? clients.name : sql<string | null>`null` })
    .from(goldBuybacks)
    .leftJoin(clients, eq(clients.id, goldBuybacks.clientId))
    .orderBy(desc(goldBuybacks.buybackDate), desc(goldBuybacks.createdAt))
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE);
  const [{ total, paid, grams }] = await db
    .select({ total: count(), paid: sql<string>`coalesce(sum(${goldBuybacks.totalPaid}),0)`, grams: sql<string>`coalesce(sum(${goldBuybacks.fineGrams}),0)` })
    .from(goldBuybacks);
  return { rows, total, paid, grams };
}

/* --------------------------------- Leady -------------------------------- */

export type LeadInput = {
  name: string;
  phone: string | null;
  email: string | null;
  channel: string | null;
  need: string | null;
  status: string;
  notes: string | null;
};

export async function listLeads(db: Db, f: { q?: string; status?: string; page: number }) {
  const where: SQL[] = [isNull(leads.deletedAt)];
  if (f.q) {
    const p = like(f.q);
    where.push(or(ilike(leads.name, p), ilike(leads.phone, p), ilike(leads.email, p), ilike(leads.need, p))!);
  }
  if (f.status) where.push(eq(leads.status, f.status));
  const cond = and(...where);
  const rows = await db.select().from(leads).where(cond).orderBy(desc(leads.createdAt)).limit(PAGE_SIZE).offset((f.page - 1) * PAGE_SIZE);
  const [{ total }] = await db.select({ total: count() }).from(leads).where(cond);
  return { rows, total };
}

export async function getLead(db: Db, id: string) {
  const [l] = await db.select().from(leads).where(and(eq(leads.id, id), isNull(leads.deletedAt)));
  return l ?? null;
}

export async function saveLead(db: Db, userId: string, id: string | null, input: LeadInput) {
  if (!id) {
    const [l] = await db.insert(leads).values(input).returning();
    await audit(db, { userId, entityType: "lead", entityId: l.id, action: "create", after: l });
    return l;
  }
  const [before] = await db.select().from(leads).where(eq(leads.id, id));
  const [after] = await db.update(leads).set({ ...input, updatedAt: new Date() }).where(eq(leads.id, id)).returning();
  await audit(db, { userId, entityType: "lead", entityId: id, action: "update", before, after });
  return after;
}

/** Lead → klient (z danymi kontaktowymi); zwraca id klienta. */
export async function convertLead(db: Db, userId: string, id: string) {
  const l = await getLead(db, id);
  if (!l) throw new Error("Nie znaleziono leada.");
  if (l.clientId) return l.clientId;
  const c = await createClient(db, userId, {
    type: "b2c",
    name: l.name,
    email: l.email,
    phone: l.phone,
    taxId: null,
    source: l.channel,
    marketingConsent: false,
    notes: [l.need, l.notes].filter(Boolean).join("\n") || null,
  });
  await db.update(leads).set({ clientId: c.id, status: l.status === "new" ? "contacted" : l.status, updatedAt: new Date() }).where(eq(leads.id, id));
  await audit(db, { userId, entityType: "lead", entityId: id, action: "update", diff: { clientId: c.id } });
  return c.id;
}
