/**
 * Start serwera: migracje, dane startowe i harmonogram NBP (JOBS_MODE=inprocess).
 * Wywoływane raz przez src/instrumentation.ts.
 */
import { getDb } from "@/db/client";
import { seed } from "@/db/seed";
import { latestRate, syncNbpRates } from "./market/service";
import { ensureBootstrapUsers } from "./auth/users";

const HOUR = 60 * 60 * 1000;

function warsawToday(): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Warsaw" }).format(new Date());
}

/** Pobiera notowania, jeśli nie ma dzisiejszych. NBP publikuje ok. 12:15 w dni robocze. */
async function syncIfStale() {
  const { db } = await getDb();
  const today = warsawToday();
  const [usd, gold] = await Promise.all([
    latestRate(db, "FX_USD", today),
    latestRate(db, "XAU_999_PLN_G", today),
  ]);
  if (usd?.date === today && gold?.date === today) return;
  try {
    const fetched = await syncNbpRates(db);
    console.info(JSON.stringify({ job: "nbp_sync", ok: true, count: fetched.length }));
  } catch (e) {
    console.error(JSON.stringify({ job: "nbp_sync", ok: false, error: String(e) }));
  }
}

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
