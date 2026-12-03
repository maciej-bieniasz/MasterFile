/** Stały klucz blokady doradczej Postgresa dla migracji (dowolna liczba, byle stała w aplikacji). */
export const MIGRATION_LOCK_KEY = 728120531;

interface LockClient {
  query(sql: string): Promise<unknown>;
  release(): void;
}

/**
 * Migracje przy starcie w chmurze: kilka instancji może wystartować naraz. Blokada doradcza
 * na sesji jednego połączenia sprawia, że migruje jedna, a pozostałe czekają i widzą gotową bazę.
 * Wymaga połączenia bezpośredniego (nie przez pgbouncer w trybie transakcji – np. w Neon adres bez „-pooler”).
 */
export async function withMigrationLock(connect: () => Promise<LockClient>, run: (client: LockClient) => Promise<void>) {
  const client = await connect();
  try {
    await client.query(`select pg_advisory_lock(${MIGRATION_LOCK_KEY})`);
    try {
      await run(client);
    } finally {
      await client.query(`select pg_advisory_unlock(${MIGRATION_LOCK_KEY})`).catch(() => undefined);
    }
  } finally {
    client.release();
  }
}
