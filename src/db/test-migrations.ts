/** Pomocnicze dla testów migracji (tylko testy). */
import { readFileSync } from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";
import type { DbHandle } from "./client";

export const ROOT = path.resolve(__dirname, "../..");
export const journal = JSON.parse(readFileSync(path.join(ROOT, "drizzle/meta/_journal.json"), "utf8")) as { entries: { tag: string; when: number }[] };

export function migrationBySuffix(suffix: string) {
  const m = journal.entries.find((e) => e.tag.endsWith(suffix));
  if (!m) throw new Error(`Brak migracji *${suffix} w dzienniku`);
  return m;
}

export const rows = async (h: DbHandle, q: string) => ((await h.db.execute(sql.raw(q))) as unknown as { rows: Record<string, unknown>[] }).rows;

/** Cofa migrację `tag` i wszystkie późniejsze (od najnowszej), żeby migrate() wykonał je ponownie. */
export async function rollbackFrom(h: DbHandle, tag: string) {
  const idx = journal.entries.findIndex((e) => e.tag === tag);
  if (idx < 0) throw new Error(`Nieznana migracja: ${tag}`);
  for (const e of journal.entries.slice(idx).reverse()) {
    for (const s of readFileSync(path.join(ROOT, "drizzle/down", `${e.tag}.sql`), "utf8").split("--> statement-breakpoint")) if (s.trim()) await h.db.execute(sql.raw(s));
    await h.db.execute(sql`delete from drizzle.__drizzle_migrations where created_at = ${e.when}`);
  }
}
