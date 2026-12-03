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
