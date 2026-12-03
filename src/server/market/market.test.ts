import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, type DbHandle } from "@/db/client";
import { seed } from "@/db/seed";
import { NbpClient } from "./nbp";
import { currentSnapshot, latestRate, persistSnapshot, setManualRate, syncNbpRates } from "./service";

/** Atrapa API NBP: odpowiedzi w formacie z api.nbp.pl (2026-12-02). */
function fakeNbp(overrides: Record<string, unknown> = {}) {
  const responses: Record<string, unknown> = {
    "/exchangerates/rates/a/usd/": {
      code: "USD",
      rates: [{ effectiveDate: "2026-12-02", mid: 4.0808 }],
    },
    "/exchangerates/rates/a/eur/": {
      code: "EUR",
      rates: [{ effectiveDate: "2026-12-02", mid: 4.2471 }],
    },
    "/cenyzlota/": [{ data: "2026-12-02", cena: 477.97 }],
    ...overrides,
  };
  return new NbpClient("https://nbp.test", async (url) => {
    const path = url.replace("https://nbp.test", "").replace("?format=json", "");
    if (!(path in responses)) return new Response("Not Found", { status: 404 });
    return Response.json(responses[path]);
  });
}

let h: DbHandle;

beforeAll(async () => {
  h = await createDb("pglite://memory");
  await h.migrate();
  await seed(h.db);
  await seed(h.db); // idempotentność
});
afterAll(() => h.close());

describe("parametry rynkowe", () => {
  it("brak notowań → czytelny błąd zamiast liczenia na zerach", async () => {
    await expect(currentSnapshot(h.db)).rejects.toThrow(/Brak parametrów/);
  });

  it("synchronizacja NBP zapisuje kursy i cenę złota (idempotentnie)", async () => {
    await syncNbpRates(h.db, fakeNbp());
    await syncNbpRates(h.db, fakeNbp());
    const gold = await latestRate(h.db, "XAU_999_PLN_G", "2026-12-02");
    expect(gold).toMatchObject({ value: "477.9700", date: "2026-12-02", source: "NBP" });
  });

  it("wpis ręczny z tego samego dnia ma pierwszeństwo przed NBP", async () => {
    await setManualRate(h.db, { kind: "FX_USD", date: "2026-12-02", value: "4.1", note: "kurs banku" });
    const usd = await latestRate(h.db, "FX_USD", "2026-12-02");
    expect(usd).toMatchObject({ value: "4.1000", source: "manual" });
  });

  it("migawka zawiera parametry, ustawienia i daty źródeł", async () => {
    const s = await persistSnapshot(h.db, "2026-12-05");
    expect(s.snapshot).toMatchObject({
      usdPln: "4.1000",
      eurPln: "4.2471",
      gold999PerGram: "477.9700",
      vatRate: "0.23",
    });
    expect(s.settings.defaultDeadlineDays).toBe(35);
  });

  it("błąd API NBP zapisuje nieudane zadanie i rzuca wyjątek", async () => {
    const broken = new NbpClient("https://nbp.test", async () => new Response("boom", { status: 500 }));
    await expect(syncNbpRates(h.db, broken)).rejects.toThrow(/HTTP 500/);
  });
});
