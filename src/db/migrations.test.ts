/**
 * Migracje: każda nowa migracja (po stanie wyjściowym) musi mieć plik „w dół”
 * drizzle/down/<tag>.sql i przejść cykl: w górę → w dół → w górę, z identycznym schematem.
 * Baza w pamięci (PGlite) – bez danych produkcyjnych.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, type DbHandle } from "./client";

const ROOT = path.resolve(__dirname, "../..");
const journal = JSON.parse(readFileSync(path.join(ROOT, "drizzle/meta/_journal.json"), "utf8")) as {
  entries: { idx: number; tag: string; when: number }[];
};
/** Migracje sprzed wprowadzenia plików „w dół” (0000–0002). Nowe muszą mieć down. */
const BASELINE_LAST_IDX = 2;
const downFile = (tag: string) => path.join(ROOT, "drizzle/down", `${tag}.sql`);
const reversible = journal.entries.filter((e) => e.idx > BASELINE_LAST_IDX);

async function schemaSnapshot(h: DbHandle) {
  const r = await h.db.execute(sql`
    select table_name, column_name, data_type, is_nullable, column_default
    from information_schema.columns where table_schema = 'public'
    order by table_name, column_name`);
  const c = await h.db.execute(sql`
    select conrelid::regclass::text as tbl, conname, pg_get_constraintdef(oid) as def
    from pg_constraint where connamespace = 'public'::regnamespace order by 1, 2`);
  return JSON.stringify([(r as { rows: unknown[] }).rows, (c as { rows: unknown[] }).rows]);
}

describe("migracje", () => {
  let h: DbHandle;
  beforeAll(async () => {
    h = await createDb("pglite://memory");
    await h.migrate();
  }, 60_000);
  afterAll(async () => h?.close());

  it("dziennik migracji jest spójny z plikami SQL", () => {
    for (const e of journal.entries) expect(existsSync(path.join(ROOT, "drizzle", `${e.tag}.sql`)), e.tag).toBe(true);
  });

  it("każda migracja po stanie wyjściowym ma plik „w dół”", () => {
    const missing = reversible.filter((e) => !existsSync(downFile(e.tag))).map((e) => `drizzle/down/${e.tag}.sql`);
    expect(missing, `Brak plików „w dół”: ${missing.join(", ")}`).toEqual([]);
  });

  it.runIf(reversible.length > 0)("w górę → w dół → w górę daje ten sam schemat", async () => {
    const before = await schemaSnapshot(h);
    for (const e of [...reversible].reverse()) {
      for (const stmt of readFileSync(downFile(e.tag), "utf8").split("--> statement-breakpoint")) {
        if (stmt.trim()) await h.db.execute(sql.raw(stmt));
      }
      await h.db.execute(sql`delete from drizzle.__drizzle_migrations where created_at = ${e.when}`);
    }
    await h.migrate();
    expect(await schemaSnapshot(h)).toBe(before);
  }, 60_000);
});
