/**
 * Start serwera: migracje, dane startowe i harmonogram NBP (JOBS_MODE=inprocess).
 * Wywoływane raz przez src/instrumentation.ts.
 */
import { getDb } from "@/db/client";
import { seed } from "@/db/seed";
import { runNbpSync } from "./jobs";
import { ensureBootstrapUsers } from "./auth/users";

const HOUR = 60 * 60 * 1000;

const syncIfStale = () =>
  runNbpSync().catch((e: unknown) => console.error(JSON.stringify({ job: "nbp_sync", ok: false, error: String(e) })));

export async function bootstrap() {
  const handle = await getDb();
  // Migracje, dane startowe i konta startowe razem: przy kilku instancjach naraz robi to jedna.
  await handle.startup(async (db) => {
    await seed(db);
    await ensureBootstrapUsers(db);
  });
  console.info(JSON.stringify({ event: "db_ready", driver: handle.driver }));

  if ((process.env.JOBS_MODE ?? "inprocess") === "inprocess") {
    void syncIfStale();
    setInterval(() => void syncIfStale(), HOUR).unref();
  }
}
