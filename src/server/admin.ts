import "server-only";
import { and, asc, desc, eq, lte } from "drizzle-orm";
import { inTransaction, type Db } from "@/db/client";
import { dec } from "@/domain/decimal";
import { dictionaries, marginRuleSets, marginRules, productionStages, settings, users } from "@/db/schema";
import { DEFAULT_SETTINGS, type BusinessSettings, type MarginRuleSet, type StoneCategory } from "@/domain/pricing";
import { todayIso } from "@/domain/workflow";
import { audit } from "./audit";
import { destroyAllSessions } from "./auth/session";
import { normalizeEmail } from "./auth/users";
import { DEFAULT_STAFF_PERMISSIONS, parsePermissions } from "./auth/policy";

/* ----------------------------- Reguły marży ----------------------------- */

/** Obowiązująca wersja reguł marży (najnowsza z datą „od” ≤ dziś). */
export async function activeMarginRuleSet(db: Db, asOf = todayIso()): Promise<(MarginRuleSet & { id: string }) | null> {
  const [set] = await db
    .select()
    .from(marginRuleSets)
    .where(lte(marginRuleSets.validFrom, asOf))
    .orderBy(desc(marginRuleSets.validFrom), desc(marginRuleSets.createdAt))
    .limit(1);
  if (!set) return null;
  return { id: set.id, version: set.version, validFrom: set.validFrom, rules: await rulesOf(db, set.id) };
}

export async function rulesOf(db: Db, ruleSetId: string) {
  const rows = await db.select().from(marginRules).where(eq(marginRules.ruleSetId, ruleSetId)).orderBy(asc(marginRules.category), asc(marginRules.caratFrom));
  return rows.map((r) => ({
    category: r.category as StoneCategory,
    caratFrom: r.caratFrom,
    caratTo: r.caratTo,
    multiplier: r.multiplier,
  }));
}

export async function listRuleSets(db: Db) {
  return db.select().from(marginRuleSets).orderBy(desc(marginRuleSets.validFrom), desc(marginRuleSets.createdAt));
}

/** Nowa wersja reguł (stare zostają, bo wskazują na nie migawki wycen). */
export async function createRuleSet(db: Db, userId: string, set: MarginRuleSet & { note: string | null }) {
  if (!set.rules.length) throw new Error("Wersja musi zawierać co najmniej jedną regułę.");
  set.rules.forEach((r, i) => {
    if (!dec(r.multiplier).gt(0)) throw new Error(`Reguła ${i + 1}: mnożnik musi być większy od 0.`);
    if ((r.caratFrom !== null && dec(r.caratFrom).lt(0)) || (r.caratTo !== null && dec(r.caratTo).lt(0)))
      throw new Error(`Reguła ${i + 1}: masa nie może być ujemna.`);
    if (r.caratFrom !== null && r.caratTo !== null && dec(r.caratFrom).gt(dec(r.caratTo)))
      throw new Error(`Reguła ${i + 1}: masa „od” większa niż „do”.`);
  });
  return inTransaction(db, (tx) => insertRuleSet(tx, userId, set));
}

async function insertRuleSet(db: Db, userId: string, set: MarginRuleSet & { note: string | null }) {
  const [row] = await db.insert(marginRuleSets).values({ version: set.version, validFrom: set.validFrom, note: set.note }).returning();
  await db.insert(marginRules).values(
    set.rules.map((r) => ({
      ruleSetId: row.id,
      category: r.category,
      caratFrom: r.caratFrom === null ? null : String(r.caratFrom),
      caratTo: r.caratTo === null ? null : String(r.caratTo),
      multiplier: String(r.multiplier),
    })),
  );
  await audit(db, { userId, entityType: "margin_rules", entityId: row.id, action: "create", after: { version: set.version, validFrom: set.validFrom, rules: set.rules.length } });
  return row;
}

/* ------------------------------ Ustawienia ------------------------------ */

export async function saveSettings(db: Db, userId: string, business: BusinessSettings, vatRate: string) {
  const before = await db.select().from(settings);
  for (const [key, value] of [
    ["business", business],
    ["vatRate", vatRate],
  ] as const) {
    await db
      .insert(settings)
      .values({ key, value, updatedBy: userId })
      .onConflictDoUpdate({ target: settings.key, set: { value, updatedBy: userId, updatedAt: new Date() } });
  }
  await audit(db, {
    userId,
    entityType: "settings",
    entityId: "business",
    action: "update",
    before: Object.fromEntries(before.map((r) => [r.key, r.value])),
    after: { business, vatRate },
  });
}

export async function getSetting<T>(db: Db, key: string, fallback: T): Promise<T> {
  const [row] = await db.select().from(settings).where(eq(settings.key, key));
  return row ? (row.value as T) : fallback;
}

export async function setSetting(db: Db, userId: string, key: string, value: unknown) {
  const before = await getSetting<unknown>(db, key, null);
  await db
    .insert(settings)
    .values({ key, value, updatedBy: userId })
    .onConflictDoUpdate({ target: settings.key, set: { value, updatedBy: userId, updatedAt: new Date() } });
  await audit(db, { userId, entityType: "settings", entityId: key, action: "update", diff: { value: [before, value] } });
}

export { DEFAULT_SETTINGS };

export type CatawikiConfig = { commissionRate: string; ownCommissionRate: string; fixedFeeTiers: { fromEur: string | number; feeEur: string | number }[] };
export const DEFAULT_CATAWIKI: CatawikiConfig = {
  commissionRate: "0.125",
  ownCommissionRate: "0.10",
  fixedFeeTiers: [
    { fromEur: 0, feeEur: 0 },
    { fromEur: 25, feeEur: "0.75" },
    { fromEur: 75, feeEur: 1 },
    { fromEur: 150, feeEur: 2 },
    { fromEur: 300, feeEur: 3 },
    { fromEur: 500, feeEur: 5 },
    { fromEur: 1000, feeEur: 10 },
  ],
};

/* ------------------------------ Użytkownicy ----------------------------- */

export async function listUsers(db: Db) {
  return db.select().from(users).orderBy(asc(users.role), asc(users.email));
}

/** Uprawnienia zapisywane w koncie: tylko dla pracownika i tylko znane klucze (admin ma wszystko, podwykonawca – portal). */
function permissionsFor(role: "admin" | "staff" | "contractor", requested: readonly string[]): string[] {
  return role === "staff" ? parsePermissions(requested) : [];
}

export async function createUser(
  db: Db,
  actorId: string,
  input: { email: string; name: string | null; role: "admin" | "staff" | "contractor"; contractorId: string | null; permissions?: readonly string[] },
) {
  if (input.role === "contractor" && !input.contractorId) throw new Error("Konto podwykonawcy musi być powiązane z podwykonawcą.");
  const permissions = permissionsFor(input.role, input.permissions ?? DEFAULT_STAFF_PERMISSIONS);
  const [u] = await db
    .insert(users)
    .values({ ...input, permissions, email: normalizeEmail(input.email), contractorId: input.role === "contractor" ? input.contractorId : null })
    .returning();
  await audit(db, { userId: actorId, entityType: "user", entityId: u.id, action: "create", after: { email: u.email, role: u.role } });
  return u;
}

/**
 * Macierz dostępów: nowe uprawnienia wielu pracowników naraz (w jednej transakcji – wszystko albo nic).
 * Tylko konta pracowników; nieznane klucze odrzucane; historia tylko przy faktycznej zmianie. Zwraca liczbę zmienionych kont.
 */
export async function setStaffPermissions(db: Db, actorId: string, changes: readonly { userId: string; permissions: readonly string[] }[]) {
  return inTransaction(db, async (tx) => {
    let changed = 0;
    for (const c of changes) {
      const [before] = await tx.select().from(users).where(eq(users.id, c.userId));
      if (!before || before.role !== "staff") throw new Error("Dostępy można ustawiać tylko kontom pracowników.");
      const permissions = parsePermissions(c.permissions);
      if (permissions.length === before.permissions.length && permissions.every((p, i) => p === before.permissions[i])) continue;
      await tx.update(users).set({ permissions, updatedAt: new Date() }).where(eq(users.id, c.userId));
      await audit(tx, { userId: actorId, entityType: "user", entityId: c.userId, action: "update", diff: { permissions: [before.permissions, permissions] } });
      changed++;
    }
    return changed;
  });
}

export async function updateUser(
  db: Db,
  actorId: string,
  id: string,
  input: { name: string | null; role: "admin" | "staff" | "contractor"; contractorId: string | null; active: boolean; permissions?: readonly string[] },
) {
  const [before] = await db.select().from(users).where(eq(users.id, id));
  if (!before) throw new Error("Nie znaleziono użytkownika.");
  if (id === actorId && (input.role !== "admin" || !input.active)) throw new Error("Nie możesz odebrać sobie roli administratora ani zablokować własnego konta.");
  if (input.role === "contractor" && !input.contractorId) throw new Error("Konto podwykonawcy musi być powiązane z podwykonawcą.");
  const [after] = await db
    .update(users)
    .set({
      ...input,
      permissions: permissionsFor(input.role, input.permissions ?? before.permissions),
      contractorId: input.role === "contractor" ? input.contractorId : null,
      updatedAt: new Date(),
    })
    .where(eq(users.id, id))
    .returning();
  // Zmiana roli lub blokada: natychmiastowe wylogowanie ze wszystkich urządzeń.
  if (before.role !== after.role || before.active !== after.active || before.contractorId !== after.contractorId) {
    await destroyAllSessions(db, id);
  }
  await audit(db, { userId: actorId, entityType: "user", entityId: id, action: "update", before, after });
  return after;
}

/* ------------------------------- Słowniki ------------------------------- */

export const DICTIONARY_KINDS: Record<string, string> = {
  priority: "Priorytety zleceń",
  purchase_type: "Typy zakupu",
  review_status: "Status opinii",
  service_type: "Typy usług serwisowych",
  collection: "Kolekcje biżuterii",
  price_tier: "Półki cenowe",
  settlement_code: "Kody rozliczeń",
  gold_color: "Kolory złota",
  cost_category: "Kategorie kosztów stałych",
  lead_channel: "Kanały pozyskania leadów",
  product_type: "Typy produktów",
};

export async function listDictionary(db: Db, kind: string) {
  return db.select().from(dictionaries).where(eq(dictionaries.kind, kind)).orderBy(asc(dictionaries.sortOrder), asc(dictionaries.label));
}

export async function upsertDictionaryEntry(
  db: Db,
  userId: string,
  kind: string,
  entry: { id: string | null; code: string; label: string; sortOrder: number; active: boolean },
) {
  if (entry.id) {
    const [before] = await db.select().from(dictionaries).where(eq(dictionaries.id, entry.id));
    const [after] = await db
      .update(dictionaries)
      .set({ label: entry.label, sortOrder: entry.sortOrder, active: entry.active })
      .where(and(eq(dictionaries.id, entry.id), eq(dictionaries.kind, kind)))
      .returning();
    await audit(db, { userId, entityType: "dictionary", entityId: entry.id, action: "update", before, after });
    return after;
  }
  const [row] = await db.insert(dictionaries).values({ kind, code: entry.code, label: entry.label, sortOrder: entry.sortOrder, active: entry.active }).returning();
  await audit(db, { userId, entityType: "dictionary", entityId: row.id, action: "create", after: row });
  return row;
}

export async function updateStageDef(db: Db, userId: string, code: string, input: { label: string; seq: number; active: boolean }) {
  const [before] = await db.select().from(productionStages).where(eq(productionStages.code, code));
  const [after] = await db.update(productionStages).set(input).where(eq(productionStages.code, code)).returning();
  await audit(db, { userId, entityType: "production_stage", entityId: code, action: "update", before, after });
}

export async function addStageDef(db: Db, userId: string, input: { code: string; label: string; seq: number }) {
  await db.insert(productionStages).values({ ...input, active: true });
  await audit(db, { userId, entityType: "production_stage", entityId: input.code, action: "create", after: input });
}
