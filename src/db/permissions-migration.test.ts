/**
 * Migracja uprawnień per pracownik: obecni pracownicy zachowują dotychczasowy dostęp
 * (wszystko poza finansami firmy), nowi dostają tylko „własne zlecenia”. Baza w pamięci.
 */
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ALL_STAFF_PERMISSIONS, DEFAULT_STAFF_PERMISSIONS } from "@/server/auth/policy";
import { createDb, type DbHandle } from "./client";
import { migrationBySuffix, rollbackFrom, rows } from "./test-migrations";

const mig = migrationBySuffix("_user_permissions");

let h: DbHandle;
beforeAll(async () => {
  h = await createDb("pglite://memory");
  await h.migrate();
  // Cofnij migrację uprawnień, dodaj użytkowników „sprzed zmiany”, wykonaj ją ponownie.
  await rollbackFrom(h, mig.tag);
  await h.db.execute(sql.raw(`insert into users (email, role) values ('p@test', 'staff'), ('a@test', 'admin'), ('c@test', 'contractor')`));
  await h.migrate();
  // Stan zaraz po 0006: cofamy późniejszą 0008 („pracownik tylko zlecenia”, ma własny test).
  await rollbackFrom(h, migrationBySuffix("_staff_orders_only").tag);
}, 60_000);
afterAll(async () => h?.close());

describe("migracja uprawnień", () => {
  it("istniejący pracownik dostaje dotychczasowy dostęp, admin i podwykonawca – pustą listę", async () => {
    const r = await rows(h, `select email, permissions from users order by email`);
    const by = Object.fromEntries(r.map((x) => [x.email, x.permissions]));
    // Dosłowna lista z migracji 0006 – późniejsza zmiana PERMISSIONS nie może po cichu zmienić oczekiwań.
    const LEGACY = ["orders.own", "orders.all", "orders.finance", "clients", "stones", "products", "appraisals", "service", "calculators", "export"];
    expect([...(by["p@test"] as string[])].sort()).toEqual([...LEGACY].sort());
    expect([...LEGACY].sort()).toEqual([...ALL_STAFF_PERMISSIONS].sort());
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
