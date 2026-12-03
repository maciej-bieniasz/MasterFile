/**
 * Połączenie z bazą wybierane przez DATABASE_URL (NFR-12):
 *  - `postgres://…`        → PostgreSQL (docker compose, VM, Cloud SQL)
 *  - `pglite://<katalog>`  → wbudowany PostgreSQL (PGlite) do pracy lokalnej bez Dockera
 *  - `pglite://memory`     → baza w pamięci (testy)
 */
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";
import { withMigrationLock } from "./migration-lock";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

/** Operacja wieloetapowa w jednej transakcji (zagnieżdżona → savepoint): błąd w połowie niczego nie zostawia. */
export const inTransaction = <T>(db: Db, fn: (tx: Db) => Promise<T>): Promise<T> => db.transaction((tx) => fn(tx as unknown as Db));

export interface DbHandle {
  db: Db;
  driver: "pg" | "pglite";
  migrate: () => Promise<void>;
  /** Start aplikacji: migracje + krok startowy (dane startowe, konta) – w chmurze pod jedną blokadą. */
  startup: (step: (db: Db) => Promise<void>) => Promise<void>;
  close: () => Promise<void>;
}

const MIGRATIONS_FOLDER = "./drizzle";

export async function createDb(url = process.env.DATABASE_URL): Promise<DbHandle> {
  if (!url) throw new Error("Brak DATABASE_URL (zob. .env.example).");

  if (url.startsWith("pglite://")) {
    const target = url.slice("pglite://".length);
    const { PGlite } = await import("@electric-sql/pglite");
    const { drizzle } = await import("drizzle-orm/pglite");
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    const inMemory = target === "memory" || target === "";
    if (!inMemory) {
      const { mkdirSync } = await import("node:fs");
      mkdirSync(target, { recursive: true });
    }
    const client = inMemory ? new PGlite() : new PGlite(target);
    const db = drizzle(client, { schema });
    return {
      db: db as unknown as Db,
      driver: "pglite",
      migrate: () => migrate(db, { migrationsFolder: MIGRATIONS_FOLDER }),
      // PGlite: jedno połączenie w jednym procesie – zapytania i tak idą po kolei.
      startup: async (step) => {
        await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
        await step(db as unknown as Db);
      },
      close: () => client.close(),
    };
  }

  if (url.startsWith("postgres://") || url.startsWith("postgresql://")) {
    const { Pool } = await import("pg");
    const { drizzle } = await import("drizzle-orm/node-postgres");
    const { migrate } = await import("drizzle-orm/node-postgres/migrator");
    const pool = new Pool({
      connectionString: url,
      max: Number(process.env.DATABASE_POOL_MAX ?? 5),
    });
    const db = drizzle(pool, { schema });
    return {
      db: db as unknown as Db,
      driver: "pg",
      // Kilka instancji w chmurze startuje naraz: migruje jedna (blokada doradcza), reszta czeka.
      migrate: () =>
        withMigrationLock(
          () => pool.connect(),
          (client) => migrate(drizzle(client as never, { schema }), { migrationsFolder: MIGRATIONS_FOLDER }),
        ),
      startup: (step) =>
        withMigrationLock(
          () => pool.connect(),
          async (client) => {
            const locked = drizzle(client as never, { schema });
            await migrate(locked, { migrationsFolder: MIGRATIONS_FOLDER });
            await step(locked as unknown as Db);
          },
        ),
      close: () => pool.end(),
    };
  }

  throw new Error(`Nieobsługiwany DATABASE_URL: ${url.split(":")[0]}://…`);
}

/** Jedno połączenie na proces (Next.js w trybie dev przeładowuje moduły). */
const globalForDb = globalThis as unknown as {
  __dbHandle?: Promise<DbHandle>;
  __migratedJournal?: string;
  __migrating?: Promise<void>;
};

export function getDb(): Promise<DbHandle> {
  globalForDb.__dbHandle ??= createDb();
  // W trybie dev serwer działa długo: nowe migracje (np. po `db:generate`) wykonują się bez restartu.
  if (process.env.NODE_ENV === "development") return globalForDb.__dbHandle.then(migrateIfChanged);
  return globalForDb.__dbHandle;
}

async function migrateIfChanged(h: DbHandle): Promise<DbHandle> {
  const { readFile } = await import("node:fs/promises");
  const journal = await readFile(`${MIGRATIONS_FOLDER}/meta/_journal.json`, "utf8").catch(() => null);
  if (journal && globalForDb.__migratedJournal !== journal) {
    globalForDb.__migrating ??= h
      .migrate()
      .then(() => {
        globalForDb.__migratedJournal = journal;
      })
      .finally(() => {
        globalForDb.__migrating = undefined;
      });
    await globalForDb.__migrating;
  }
  return h;
}
