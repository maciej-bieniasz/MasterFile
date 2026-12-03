/**
 * Migracja 0008: istniejący pracownicy widzą wyłącznie zlecenia – zostają im tylko uprawnienia
 * do zleceń; zmiana zapisana w historii, a migracja „w dół” przywraca poprzednie uprawnienia.
 */
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createDb, type DbHandle } from "./client";
import { migrationBySuffix, rollbackFrom, ROOT, rows } from "./test-migrations";

const mig = migrationBySuffix("_staff_orders_only");
const BEFORE: Record<string, string[]> = {
  "pelny@test": ["orders.own", "orders.all", "orders.finance", "clients", "stones", "products", "appraisals", "service", "calculators", "export"],
  "moduly@test": ["clients", "stones"],
  "podstawowy@test": ["orders.own"],
  "kwoty@test": ["service", "orders.finance"],
  "pusty@test": [],
};
const lit = (a: string[]) => `array[${a.map((p) => `'${p}'`).join(",")}]::text[]`;
const perms = async () =>
  Object.fromEntries((await rows(h, `select email, role, permissions from users order by email`)).map((r) => [r.email, r.permissions]));
const marked = async () => (await rows(h, `select entity_id from audit_log where entity_type = 'user' and diff->>'migracja' = '0008'`)).length;

let h: DbHandle;
beforeAll(async () => {
  h = await createDb("pglite://memory");
  await h.migrate();
  await rollbackFrom(h, mig.tag);
  for (const [email, p] of Object.entries(BEFORE)) await h.db.execute(sql.raw(`insert into users (email, role, permissions) values ('${email}', 'staff', ${lit(p)})`));
  await h.db.execute(sql.raw(`insert into users (email, role, permissions) values ('admin@test', 'admin', '{}'), ('podwyk@test', 'contractor', '{}')`));
  await h.migrate();
}, 60_000);
afterAll(async () => h?.close());

describe("migracja 0008: pracownik tylko zlecenia", () => {
  it("zostają tylko uprawnienia do zleceń (kolejność zachowana); bez własnych/wszystkich – „własne”", async () => {
    expect(await perms()).toEqual({
      "admin@test": [],
      "kwoty@test": ["orders.own", "orders.finance"],
      "moduly@test": ["orders.own"],
      "pelny@test": ["orders.own", "orders.all", "orders.finance"],
      "podstawowy@test": ["orders.own"],
      "podwyk@test": [],
      "pusty@test": ["orders.own"],
    });
  });

  it("historia: wpis tylko przy faktycznej zmianie, z poprzednimi i nowymi uprawnieniami", async () => {
    expect(await marked()).toBe(4);
    const [r] = await rows(h, `select a.diff from audit_log a join users u on u.id::text = a.entity_id where u.email = 'moduly@test' and a.diff->>'migracja' = '0008'`);
    expect((r.diff as { permissions: unknown }).permissions).toEqual([["clients", "stones"], ["orders.own"]]);
  });

  it("w dół: poprzednie uprawnienia wracają, wpisy migracji znikają", async () => {
    for (const s of readFileSync(path.join(ROOT, "drizzle/down", `${mig.tag}.sql`), "utf8").split("--> statement-breakpoint")) if (s.trim()) await h.db.execute(sql.raw(s));
    const p = await perms();
    for (const [email, before] of Object.entries(BEFORE)) expect(p[email]).toEqual(before);
    expect(await marked()).toBe(0);
  });
});
