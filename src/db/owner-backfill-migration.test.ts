/**
 * Migracja 0007: istniejące zlecenia bez opiekuna dostają jako opiekuna osobę, która je założyła
 * w aplikacji (wpis „create” w historii). Zlecenia z importu (bez takiego wpisu) zostają bez opiekuna.
 */
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, type DbHandle } from "./client";
import { migrationBySuffix, rollbackFrom, rows } from "./test-migrations";

const mig = migrationBySuffix("_order_owner_backfill");

let h: DbHandle;
beforeAll(async () => {
  h = await createDb("pglite://memory");
  await h.migrate();
  await rollbackFrom(h, mig.tag);
  for (const s of [
    `insert into users (id, email, role) values
      ('00000000-0000-4000-8000-000000000001', 'staff@test', 'staff'),
      ('00000000-0000-4000-8000-000000000002', 'admin@test', 'admin'),
      ('00000000-0000-4000-8000-000000000003', 'contr@test', 'contractor'),
      ('00000000-0000-4000-8000-000000000004', 'later@test', 'staff')`,
    `insert into workshop_orders (id, number, owner_id) values
      ('10000000-0000-4000-8000-000000000001', 'PR-1', null),
      ('10000000-0000-4000-8000-000000000002', 'PR-2', null),
      ('10000000-0000-4000-8000-000000000003', 'PR-3', null),
      ('10000000-0000-4000-8000-000000000004', 'PR-4', null),
      ('10000000-0000-4000-8000-000000000005', 'PR-5', '00000000-0000-4000-8000-000000000002')`,
    `insert into audit_log (user_id, entity_type, entity_id, action, at) values
      ('00000000-0000-4000-8000-000000000001', 'order', '10000000-0000-4000-8000-000000000001', 'create', '2026-01-01'),
      ('00000000-0000-4000-8000-000000000004', 'order', '10000000-0000-4000-8000-000000000001', 'create', '2026-02-01'),
      ('00000000-0000-4000-8000-000000000002', 'order', '10000000-0000-4000-8000-000000000002', 'create', '2026-01-01'),
      ('00000000-0000-4000-8000-000000000003', 'order', '10000000-0000-4000-8000-000000000003', 'create', '2026-01-01'),
      ('00000000-0000-4000-8000-000000000001', 'order', '10000000-0000-4000-8000-000000000004', 'update', '2026-01-01'),
      ('00000000-0000-4000-8000-000000000001', 'order', '10000000-0000-4000-8000-000000000005', 'create', '2026-01-01'),
      (null, 'import', 'commit', 'create', '2026-01-01')`,
  ])
    await h.db.execute(sql.raw(s));
  await h.migrate();
}, 60_000);
afterAll(async () => h?.close());

describe("uzupełnienie opiekunów zleceń z historii", () => {
  it("opiekun = autor najwcześniejszego wpisu „create”, tylko pracownik/admin; ręcznie ustawiony bez zmian", async () => {
    const r = await rows(h, `select number, owner_id from workshop_orders where number like 'PR-%' order by number`);
    expect(Object.fromEntries(r.map((x) => [x.number, x.owner_id]))).toEqual({
      "PR-1": "00000000-0000-4000-8000-000000000001", // najwcześniejszy wpis, nie późniejszy
      "PR-2": "00000000-0000-4000-8000-000000000002",
      "PR-3": null, // podwykonawca nie zostaje opiekunem
      "PR-4": null, // tylko „update” – nie wiadomo, kto założył (np. import)
      "PR-5": "00000000-0000-4000-8000-000000000002", // już ustawiony – bez zmian
    });
  });
});
