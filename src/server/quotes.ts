import "server-only";
import { desc, eq, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { calcSnapshots, clients, quotes, users } from "@/db/schema";
import { audit } from "./audit";
import { currentSnapshot, persistSnapshot } from "./market/service";

export const snapshotForQuote = currentSnapshot;

export const QUOTE_KINDS: Record<string, string> = {
  ring: "Pierścionek",
  bands: "Obrączki",
  appraisal: "Ekspertyza",
  diamond: "Wycena kamienia",
  catawiki: "Catawiki",
  buyback: "Skup złota",
};

/** Zapis wyceny z migawką parametrów (FR-13): kursy, cena złota, ustawienia i wersja reguł marży. */
export async function saveQuote(
  db: Db,
  q: { kind: string; userId: string; clientId: string | null; orderId?: string | null; inputs: unknown; result: unknown; ruleSetId: string | null },
) {
  const { id: snapshotId } = await persistSnapshot(db);
  if (q.ruleSetId) await db.update(calcSnapshots).set({ marginRuleSetId: q.ruleSetId }).where(eq(calcSnapshots.id, snapshotId));
  const clientId = q.clientId && /^[0-9a-f-]{36}$/i.test(q.clientId) ? q.clientId : null;
  const [row] = await db
    .insert(quotes)
    .values({ kind: q.kind, clientId, orderId: q.orderId ?? null, inputs: q.inputs as object, result: q.result as object, snapshotId, createdBy: q.userId })
    .returning({ id: quotes.id });
  await audit(db, { userId: q.userId, entityType: "quote", entityId: row.id, action: "create", diff: { kind: q.kind } });
  return row.id;
}

export async function recentQuotes(db: Db, limit = 50, opts: { showClient?: boolean } = {}) {
  return db
    .select({ q: quotes, client: opts.showClient ? clients.name : sql<string | null>`null`, who: users.email })
    .from(quotes)
    .leftJoin(clients, eq(clients.id, quotes.clientId))
    .leftJoin(users, eq(users.id, quotes.createdBy))
    .orderBy(desc(quotes.createdAt))
    .limit(limit);
}
