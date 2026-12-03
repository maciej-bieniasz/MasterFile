import "server-only";
import { asc, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { contractors, dictionaries, productionStages, suppliers } from "@/db/schema";

/** Duża strona: sortowanie w tabelach obejmuje wtedy wszystkie rekordy przy obecnych wolumenach. */
export const PAGE_SIZE = 500;

export function pageOf(sp: Record<string, string | string[] | undefined>) {
  const p = Number(Array.isArray(sp.strona) ? sp.strona[0] : sp.strona);
  return Number.isFinite(p) && p > 0 ? Math.floor(p) : 1;
}

export const str = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

/** Wzorzec ILIKE bezpieczny dla znaków specjalnych. */
export const like = (q: string) => `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;

export async function dictionaryOptions(db: Db, kind: string) {
  const rows = await db
    .select()
    .from(dictionaries)
    .where(eq(dictionaries.kind, kind))
    .orderBy(asc(dictionaries.sortOrder));
  return rows.filter((r) => r.active).map((r) => ({ value: r.code, label: r.label }));
}

export async function dictionaryLabels(db: Db, kind: string) {
  const rows = await db.select().from(dictionaries).where(eq(dictionaries.kind, kind));
  return Object.fromEntries(rows.map((r) => [r.code, r.label])) as Record<string, string>;
}

export async function supplierOptions(db: Db) {
  const rows = await db.select().from(suppliers).orderBy(asc(suppliers.name));
  return rows.map((r) => ({ value: r.id, label: r.name }));
}

export async function contractorOptions(db: Db) {
  const rows = await db.select().from(contractors).orderBy(asc(contractors.name));
  return rows.filter((r) => r.active).map((r) => ({ value: r.id, label: r.name }));
}

export async function stageList(db: Db) {
  return db.select().from(productionStages).orderBy(asc(productionStages.seq));
}

export async function productFormOptions(db: Db) {
  const [collection, tier, goldColor, type] = await Promise.all([
    dictionaryOptions(db, "collection"),
    dictionaryOptions(db, "price_tier"),
    dictionaryOptions(db, "gold_color"),
    dictionaryOptions(db, "product_type"),
  ]);
  return { collection, tier, goldColor, type };
}
