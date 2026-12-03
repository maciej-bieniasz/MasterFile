import { describe, expect, it } from "vitest";
import { MIGRATION_LOCK_KEY, withMigrationLock } from "./migration-lock";

function fakeClient(log: string[], failOn?: string) {
  return {
    query: async (sql: string) => {
      log.push(sql.includes("unlock") ? "unlock" : sql.includes("lock") ? "lock" : sql);
      if (failOn && sql.includes(failOn)) throw new Error(failOn);
    },
    release: (err?: Error) => void log.push(err ? "release(destroy)" : "release"),
  };
}

describe("blokada migracji", () => {
  it("kolejność: blokada → migracja → zwolnienie → oddanie połączenia", async () => {
    const log: string[] = [];
    await withMigrationLock(async () => fakeClient(log), async () => void log.push("migrate"));
    expect(log).toEqual(["lock", "migrate", "unlock", "release"]);
  });

  it("błąd migracji: blokada zwolniona, połączenie oddane, błąd przekazany dalej", async () => {
    const log: string[] = [];
    await expect(
      withMigrationLock(async () => fakeClient(log), async () => {
        throw new Error("zła migracja");
      }),
    ).rejects.toThrow("zła migracja");
    expect(log).toEqual(["lock", "unlock", "release(destroy)"]);
  });

  it("nieudana blokada: migracja się nie wykonuje, połączenie oddane", async () => {
    const log: string[] = [];
    await expect(withMigrationLock(async () => fakeClient(log, "pg_advisory_lock"), async () => void log.push("migrate"))).rejects.toThrow();
    expect(log).toEqual(["lock", "release(destroy)"]);
  });

  it("dwie równoległe migracje nie nachodzą na siebie (blokada jak w Postgresie)", async () => {
    let held = false;
    const waiters: (() => void)[] = [];
    const events: string[] = [];
    const client = (name: string) => ({
      query: async (sql: string) => {
        if (sql.includes(`pg_advisory_lock(${MIGRATION_LOCK_KEY})`)) {
          while (held) await new Promise<void>((r) => waiters.push(r));
          held = true;
        } else if (sql.includes("unlock")) {
          held = false;
          waiters.shift()?.();
        }
      },
      release: () => void events.push(`${name}:release`),
    });
    const run = (name: string) => async () => {
      events.push(`${name}:start`);
      await new Promise((r) => setTimeout(r, 5));
      events.push(`${name}:end`);
    };
    await Promise.all([withMigrationLock(async () => client("A"), run("A")), withMigrationLock(async () => client("B"), run("B"))]);
    expect(events.filter((e) => !e.endsWith("release"))).toEqual(["A:start", "A:end", "B:start", "B:end"]);
  });
});
