/**
 * Start serwera: migracje, dane startowe i harmonogram NBP (JOBS_MODE=inprocess).
 * Wywoływane raz przez src/instrumentation.ts.
 */
import { getDb } from "@/db/client";
import { seed } from "@/db/seed";
import { runNbpSync } from "./jobs";
import { ensureBootstrapUsers } from "./auth/users";

const HOUR = 60 * 60 * 1000;

const syncIfStale = () => runNbpSync().catch(() => undefined);

export async function bootstrap() {
  const handle = await getDb();
  await handle.migrate();
  await seed(handle.db);
  await ensureBootstrapUsers(handle.db);
  console.info(JSON.stringify({ event: "db_ready", driver: handle.driver }));

  if ((process.env.JOBS_MODE ?? "inprocess") === "inprocess") {
    void syncIfStale();
    setInterval(() => void syncIfStale(), HOUR).unref();
  }
}
