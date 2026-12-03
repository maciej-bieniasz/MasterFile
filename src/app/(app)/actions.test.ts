import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/server/auth/dal", () => ({ assertPermission: vi.fn(async () => ({ id: "test", role: "admin" })) }));
process.env.DATABASE_URL = "pglite://memory";

const { getDb } = await import("@/db/client");
const { seed } = await import("@/db/seed");
const { setManualRate } = await import("@/server/market/service");
const { quoteRingAction } = await import("./actions");

function form(values: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, v);
  return f;
}

const base = {
  variant: "II",
  centerCategory: "natural",
  centerCarat: "0,5",
  centerPriceUsd: "1 000",
  sideCategory: "melee_natural",
  sideCarat: "",
  sidePriceUsd: "150",
  gold585Grams: "4",
  gold750Grams: "",
  design: "500",
  casting: "100",
  setting: "700",
  rhodium: "0",
};

describe("akcja wyceny pierścionka", () => {
  beforeAll(async () => {
    const { db, migrate } = await getDb();
    await migrate();
    await seed(db);
  });

  it("bez parametrów rynkowych zwraca czytelny komunikat", async () => {
    const r = await quoteRingAction({}, form(base));
    expect(r.error).toMatch(/Brak parametrów/);
  });

  it("liczy wycenę z polskim formatem liczb (przecinek, spacje) = wynik z arkusza", async () => {
    const { db } = await getDb();
    await setManualRate(db, { kind: "FX_USD", date: "2026-01-01", value: "4.1" });
    await setManualRate(db, { kind: "FX_EUR", date: "2026-01-01", value: "4.25" });
    await setManualRate(db, { kind: "XAU_999_PLN_G", date: "2026-01-01", value: "590" });
    const r = await quoteRingAction({}, form(base));
    expect(r.error).toBeUndefined();
    // Zgodne z testem domenowym (formuły K20/K21 arkusza).
    expect(r.result?.priceGross).toBe("16083.73");
    expect(r.result?.costNet).toBe("7395.60");
    expect(r.result?.rating).toBe("standard");
  });

  it("odrzuca niepoprawne liczby", async () => {
    const r = await quoteRingAction({}, form({ ...base, gold585Grams: "abc" }));
    expect(r.error).toMatch(/gold585Grams/);
  });
});
