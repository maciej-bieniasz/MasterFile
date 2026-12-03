/**
 * Pobieranie kursów i ceny złota z API NBP (FR-10, docs/architektura.md rozdz. 6).
 * https://api.nbp.pl: tabela A (kursy średnie) i ceny złota (PLN/g, próba 1000).
 */
import { z } from "zod";

export type RateKind = "FX_USD" | "FX_EUR" | "XAU_999_PLN_G";

export interface FetchedRate {
  kind: RateKind;
  /** Data notowania RRRR-MM-DD. */
  date: string;
  value: string;
}

const fxSchema = z.object({
  code: z.string(),
  rates: z.array(z.object({ effectiveDate: z.string(), mid: z.number() })).min(1),
});
const goldSchema = z.array(z.object({ data: z.string(), cena: z.number() })).min(1);

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

export class NbpClient {
  constructor(
    private readonly baseUrl = process.env.NBP_API_URL ?? "https://api.nbp.pl/api",
    private readonly fetchImpl: FetchLike = fetch,
  ) {}

  private async getJson(path: string): Promise<unknown | null> {
    const res = await this.fetchImpl(`${this.baseUrl}${path}?format=json`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(10_000),
    });
    // 404 = brak notowania w danym dniu (weekend, święto).
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`NBP ${path}: HTTP ${res.status}`);
    return res.json();
  }

  /** Kurs średni waluty: najnowszy albo z dnia `date`. */
  async fxRate(code: "USD" | "EUR", date?: string): Promise<FetchedRate | null> {
    const json = await this.getJson(`/exchangerates/rates/a/${code.toLowerCase()}/${date ?? ""}`.replace(/\/$/, "/"));
    if (json === null) return null;
    const parsed = fxSchema.parse(json);
    const r = parsed.rates[parsed.rates.length - 1];
    return { kind: code === "USD" ? "FX_USD" : "FX_EUR", date: r.effectiveDate, value: String(r.mid) };
  }

  /** Cena 1 g złota próby 1000 w PLN: najnowsza albo z dnia `date`. */
  async goldPrice(date?: string): Promise<FetchedRate | null> {
    const json = await this.getJson(`/cenyzlota/${date ?? ""}`.replace(/\/$/, "/"));
    if (json === null) return null;
    const parsed = goldSchema.parse(json);
    const r = parsed[parsed.length - 1];
    return { kind: "XAU_999_PLN_G", date: r.data, value: String(r.cena) };
  }

  /** Ostatnie notowanie z dnia `date` lub wcześniejsze (do 10 dni wstecz). */
  async onOrBefore<T extends FetchedRate>(
    fetcher: (d: string) => Promise<T | null>,
    date: string,
  ): Promise<T | null> {
    const d = new Date(`${date}T12:00:00Z`);
    for (let i = 0; i < 10; i++) {
      const r = await fetcher(d.toISOString().slice(0, 10));
      if (r) return r;
      d.setUTCDate(d.getUTCDate() - 1);
    }
    return null;
  }
}
