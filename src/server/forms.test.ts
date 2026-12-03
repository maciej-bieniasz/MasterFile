import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const { optVatRate, runAction } = await import("./forms");

describe("optVatRate – stawka VAT z formularza", () => {
  it("puste pole → domyślne 23%", () => {
    expect(optVatRate.parse("")).toBe("0.23");
    expect(optVatRate.parse(undefined)).toBe("0.23");
    expect(optVatRate.parse(null)).toBe("0.23");
  });
  it("przyjmuje 0–1 także z przecinkiem", () => {
    expect(optVatRate.parse("0,08")).toBe("0.08");
    expect(optVatRate.parse("0")).toBe("0");
    expect(optVatRate.parse("1")).toBe("1");
  });
  it("odrzuca ujemne, > 1 (np. „23” zamiast 0,23) i tekst", () => {
    for (const v of ["-1", "-0.5", "1.01", "23", "abc"]) expect(optVatRate.safeParse(v).success, v).toBe(false);
  });
});

describe("runAction – błędy bazy", () => {
  it("naruszenie CHECK (23514) → czytelny komunikat bez treści SQL", async () => {
    const err = Object.assign(new Error('Failed query: insert into "stones" ("cost_pln") values ($1) params: -1'), {
      cause: { code: "23514", constraint: "stones_amounts_check" },
    });
    const r = await runAction(async () => {
      throw err;
    });
    expect(r.error).toBeDefined();
    expect(r.error).not.toMatch(/Failed query|insert|params/);
    expect(r.error).toMatch(/niedozwolon|zakres/i);
  });
});

describe("parseForm – pola, których przeglądarka nie wysłała", () => {
  it("niezaznaczony checkbox i pola ukryte dla danej roli dają false/null, a nie błąd walidacji", async () => {
    const { z } = await import("zod");
    const { checkbox, optDate, optDecimal, optText, optUuid, optVatRate, parseForm } = await import("./forms");
    const schema = z.object({ c: checkbox, t: optText, d: optDecimal, dt: optDate, u: optUuid, v: optVatRate });
    expect(parseForm(schema, new FormData())).toEqual({ data: { c: false, t: null, d: null, dt: null, u: null, v: "0.23" } });
  });
  it("pole wymagane bez wartości: czytelny komunikat zamiast „expected nonoptional”", async () => {
    const { z } = await import("zod");
    const { parseForm, reqDecimal, reqText } = await import("./forms");
    const r = parseForm(z.object({ n: reqText("Nazwa"), k: reqDecimal("Kwota") }), new FormData());
    expect(r).toEqual({ error: "Nazwa: pole wymagane · Kwota: pole wymagane" });
  });
  it("podana wartość nadal jest sprawdzana: „off”/pusty checkbox → false, „abc” w liczbie → błąd", async () => {
    const { z } = await import("zod");
    const { checkbox, optDecimal, parseForm } = await import("./forms");
    const fd = new FormData();
    fd.set("c", "off");
    fd.set("e", "");
    fd.set("d", "abc");
    expect(parseForm(z.object({ c: checkbox, e: checkbox, d: optDecimal }), fd)).toEqual({ error: "Niepoprawna liczba: „abc”" });
    fd.set("d", "1,5");
    expect(parseForm(z.object({ c: checkbox, e: checkbox, d: optDecimal }), fd)).toEqual({ data: { c: false, e: false, d: "1.5" } });
  });
});
