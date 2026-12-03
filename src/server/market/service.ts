/**
 * Parametry rynkowe: zapis notowań NBP, ręczne nadpisania i budowa migawki (FR-10..15, FR-13).
 */
import { and, desc, eq, lte } from "drizzle-orm";
import type { Db } from "@/db/client";
import { calcSnapshots, jobRuns, marketRates, settings as settingsTable } from "@/db/schema";
import { DEFAULT_SETTINGS, type BusinessSettings, type CalcSnapshot } from "@/domain/pricing";
import { NbpClient, type FetchedRate } from "./nbp";

export const RATE_KINDS = {
  FX_USD: "Kurs USD/PLN",
  FX_EUR: "Kurs EUR/PLN",
  XAU_999_PLN_G: "Złoto czyste (próba 1000), PLN/g",
  XPT_999_PLN_G: "Platyna czysta, PLN/g",
} as const;
export type MarketRateKind = keyof typeof RATE_KINDS;

/** Pobiera bieżące notowania NBP i zapisuje je (idempotentnie po rodzaj + data + źródło). */
export async function syncNbpRates(db: Db, client = new NbpClient()) {
  const run = await db.insert(jobRuns).values({ job: "nbp_sync" }).returning({ id: jobRuns.id });
  try {
    const fetched = (
      await Promise.all([client.fxRate("USD"), client.fxRate("EUR"), client.goldPrice()])
    ).filter((r): r is FetchedRate => r !== null);
    for (const r of fetched) {
      await db
        .insert(marketRates)
        .values({ kind: r.kind, rateDate: r.date, value: r.value, source: "NBP" })
        .onConflictDoNothing();
    }
    const message = fetched.map((r) => `${r.kind}=${r.value} (${r.date})`).join(", ");
    await db
      .update(jobRuns)
      .set({ finishedAt: new Date(), ok: true, message })
      .where(eq(jobRuns.id, run[0].id));
    return fetched;
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    await db
      .update(jobRuns)
      .set({ finishedAt: new Date(), ok: false, message })
      .where(eq(jobRuns.id, run[0].id));
    throw e;
  }
}

export interface LatestRate {
  kind: MarketRateKind;
  value: string;
  date: string;
  source: "NBP" | "manual" | "import";
}

/**
 * Najnowsza wartość parametru na dzień `asOf`. Przy tej samej dacie wpis ręczny
 * ma pierwszeństwo przed NBP (FR-11).
 */
export async function latestRate(
  db: Db,
  kind: MarketRateKind,
  asOf = new Date().toISOString().slice(0, 10),
): Promise<LatestRate | null> {
  const rows = await db
    .select()
    .from(marketRates)
    .where(and(eq(marketRates.kind, kind), lte(marketRates.rateDate, asOf)))
    .orderBy(desc(marketRates.rateDate), desc(marketRates.fetchedAt))
    .limit(5);
  if (rows.length === 0) return null;
  const topDate = rows[0].rateDate;
  const sameDay = rows.filter((r) => r.rateDate === topDate);
  const pick = sameDay.find((r) => r.source === "manual") ?? sameDay[0];
  return { kind, value: pick.value, date: pick.rateDate, source: pick.source };
}

export async function setManualRate(
  db: Db,
  input: { kind: MarketRateKind; date: string; value: string; note?: string; userId?: string },
) {
  await db
    .insert(marketRates)
    .values({
      kind: input.kind,
      rateDate: input.date,
      value: input.value,
      source: "manual",
      note: input.note,
      createdBy: input.userId,
    })
    .onConflictDoUpdate({
      target: [marketRates.kind, marketRates.rateDate, marketRates.source],
      set: { value: input.value, note: input.note, fetchedAt: new Date() },
    });
}

export async function loadSettings(db: Db): Promise<BusinessSettings & { vatRate: string }> {
  const rows = await db.select().from(settingsTable);
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return {
    ...DEFAULT_SETTINGS,
    ...(map.business as Partial<BusinessSettings> | undefined),
    vatRate: map.vatRate === undefined ? "0.23" : String(map.vatRate),
  };
}

export class MissingRateError extends Error {}

/** Aktualne parametry do wyliczeń + daty i źródła (do zapisania w calc_snapshots). */
export async function currentSnapshot(db: Db, asOf?: string) {
  const [usd, eur, gold, pt, s] = await Promise.all([
    latestRate(db, "FX_USD", asOf),
    latestRate(db, "FX_EUR", asOf),
    latestRate(db, "XAU_999_PLN_G", asOf),
    latestRate(db, "XPT_999_PLN_G", asOf),
    loadSettings(db),
  ]);
  const missing = [
    !usd && "kurs USD",
    !eur && "kurs EUR",
    !gold && "cena złota",
  ].filter(Boolean);
  if (missing.length) {
    throw new MissingRateError(
      `Brak parametrów: ${missing.join(", ")}. Uruchom pobieranie z NBP lub wpisz wartości ręcznie.`,
    );
  }
  const snapshot: CalcSnapshot = {
    usdPln: usd!.value,
    eurPln: eur!.value,
    gold999PerGram: gold!.value,
    platinum999PerGram: pt?.value,
    vatRate: s.vatRate,
  };
  return { snapshot, sources: { usd, eur, gold, platinum: pt }, settings: s };
}

/** Zapisuje migawkę parametrów i zwraca jej id (wiązane z wyceną, zleceniem, SKU…). */
export async function persistSnapshot(db: Db, asOf?: string) {
  const { snapshot, sources, settings: s } = await currentSnapshot(db, asOf);
  const [row] = await db
    .insert(calcSnapshots)
    .values({ rates: { ...snapshot, sources }, settings: s })
    .returning({ id: calcSnapshots.id });
  return { id: row.id, snapshot, settings: s };
}

/** Odczyt zapisanej migawki (np. parametry z dnia wyceny zlecenia). */
export async function loadSnapshot(db: Db, id: string): Promise<{ snapshot: CalcSnapshot; settings: BusinessSettings; createdAt: Date } | null> {
  const [row] = await db.select().from(calcSnapshots).where(eq(calcSnapshots.id, id));
  if (!row) return null;
  const r = row.rates as CalcSnapshot;
  return {
    snapshot: {
      usdPln: r.usdPln,
      eurPln: r.eurPln,
      gold999PerGram: r.gold999PerGram,
      platinum999PerGram: r.platinum999PerGram,
      vatRate: r.vatRate,
    },
    settings: { ...DEFAULT_SETTINGS, ...(row.settings as Partial<BusinessSettings>) },
    createdAt: row.createdAt,
  };
}

/** Kurs waluty na dzień (do zakupów): ostatni dostępny do tej daty włącznie. */
export async function fxRateOn(db: Db, currency: "PLN" | "USD" | "EUR", date: string | null) {
  if (currency === "PLN") return { value: "1", source: "manual" as const, date };
  const r = await latestRate(db, currency === "USD" ? "FX_USD" : "FX_EUR", date ?? undefined);
  return r ? { value: r.value, source: r.source, date: r.date } : null;
}
