/** Stały klucz blokady doradczej Postgresa dla startu aplikacji (dowolna liczba, byle stała). */
export const MIGRATION_LOCK_KEY = 728120531;

interface LockClient {
  query(sql: string): Promise<unknown>;
  /** Z błędem: sterownik pg niszczy połączenie zamiast oddać je do puli. */
  release(err?: Error): void;
}

/**
 * Start w chmurze: kilka instancji może wystartować naraz. Blokada doradcza na sesji jednego
 * połączenia sprawia, że migracje i dane startowe wykonuje jedna, a pozostałe czekają i widzą gotową bazę.
 * Wymaga połączenia bezpośredniego (nie przez pgbouncer w trybie transakcji – np. w Neon adres bez „-pooler”).
 */
export async function withMigrationLock(connect: () => Promise<LockClient>, run: (client: LockClient) => Promise<void>) {
  const client = await connect();
  let failure: Error | undefined;
  try {
    await client.query(`select pg_advisory_lock(${MIGRATION_LOCK_KEY})`);
    try {
      await run(client);
    } finally {
      await client.query(`select pg_advisory_unlock(${MIGRATION_LOCK_KEY})`).catch(() => undefined);
    }
  } catch (e) {
    failure = e instanceof Error ? e : new Error(String(e));
    throw e;
  } finally {
    client.release(failure);
  }
}
