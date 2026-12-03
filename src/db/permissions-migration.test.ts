/**
 * Migracja uprawnień per pracownik: obecni pracownicy zachowują dotychczasowy dostęp
 * (wszystko poza finansami firmy), nowi dostają tylko „własne zlecenia”. Baza w pamięci.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ALL_STAFF_PERMISSIONS, DEFAULT_STAFF_PERMISSIONS } from "@/server/auth/policy";
import { createDb, type DbHandle } from "./client";

const ROOT = path.resolve(__dirname, "../..");
const journal = JSON.parse(readFileSync(path.join(ROOT, "drizzle/meta/_journal.json"), "utf8")) as { entries: { tag: string; when: number }[] };
const mig = journal.entries.find((e) => e.tag.endsWith("_user_permissions"))!;
const rows = async (h: DbHandle, q: string) => ((await h.db.execute(sql.raw(q))) as unknown as { rows: Record<string, unknown>[] }).rows;

let h: DbHandle;
beforeAll(async () => {
  h = await createDb("pglite://memory");
  await h.migrate();
  // Cofnij migrację uprawnień, dodaj użytkowników „sprzed zmiany”, wykonaj ją ponownie.
  for (const s of readFileSync(path.join(ROOT, "drizzle/down", `${mig.tag}.sql`), "utf8").split("--> statement-breakpoint")) if (s.trim()) await h.db.execute(sql.raw(s));
  await h.db.execute(sql`delete from drizzle.__drizzle_migrations where created_at = ${mig.when}`);
  await h.db.execute(sql.raw(`insert into users (email, role) values ('p@test', 'staff'), ('a@test', 'admin'), ('c@test', 'contractor')`));
  await h.migrate();
}, 60_000);
afterAll(async () => h?.close());

describe("migracja uprawnień", () => {
  it("istniejący pracownik dostaje dotychczasowy dostęp, admin i podwykonawca – pustą listę", async () => {
    const r = await rows(h, `select email, permissions from users order by email`);
    const by = Object.fromEntries(r.map((x) => [x.email, x.permissions]));
    expect([...(by["p@test"] as string[])].sort()).toEqual([...ALL_STAFF_PERMISSIONS].sort());
    expect(by["a@test"]).toEqual([]);
    expect(by["c@test"]).toEqual([]);
  });

  it("nowy pracownik domyślnie: tylko własne zlecenia", async () => {
    const [r] = await rows(h, `insert into users (email, role) values ('n@test', 'staff') returning permissions`);
    expect(r.permissions).toEqual(DEFAULT_STAFF_PERMISSIONS);
  });

  it("baza odrzuca nieznany klucz uprawnienia", async () => {
    await expect(h.db.execute(sql.raw(`insert into users (email, permissions) values ('x@test', '{orders.own,root}')`))).rejects.toMatchObject({ cause: { code: "23514" } });
  });

  it("zlecenie ma opiekuna; usunięcie użytkownika czyści przypisanie", async () => {
    const [u] = await rows(h, `insert into users (email) values ('o@test') returning id`);
    await h.db.execute(sql.raw(`insert into workshop_orders (number, owner_id) values ('T-1', '${u.id}')`));
    await h.db.execute(sql.raw(`delete from users where id = '${u.id}'`));
    const [o] = await rows(h, `select owner_id from workshop_orders where number = 'T-1'`);
    expect(o.owner_id).toBeNull();
  });
});
