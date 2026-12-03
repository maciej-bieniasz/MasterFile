/**
 * Zadania cykliczne. JOBS_MODE=inprocess: wywołuje je zegar w bootstrap.ts (serwer działający stale).
 * JOBS_MODE=http: wywołuje je harmonogram z zewnątrz (Cloud Scheduler → POST /api/jobs/nbp),
 * bo instancja w chmurze bezserwerowej usypia i zegar w procesie nie działa.
 */
import { getDb } from "@/db/client";
import { latestRate, syncNbpRates } from "./market/service";

function warsawToday(): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Warsaw" }).format(new Date());
}

/** Pobiera notowania, jeśli nie ma dzisiejszych. NBP publikuje ok. 12:15 w dni robocze. */
export async function runNbpSync(): Promise<{ synced: boolean; count?: number }> {
  const { db } = await getDb();
  const today = warsawToday();
  const [usd, gold] = await Promise.all([
    latestRate(db, "FX_USD", today),
    latestRate(db, "XAU_999_PLN_G", today),
  ]);
  if (usd?.date === today && gold?.date === today) return { synced: false };
  try {
    const fetched = await syncNbpRates(db);
    console.info(JSON.stringify({ job: "nbp_sync", ok: true, count: fetched.length }));
    return { synced: true, count: fetched.length };
  } catch (e) {
    console.error(JSON.stringify({ job: "nbp_sync", ok: false, error: String(e) }));
    throw e;
  }
}
