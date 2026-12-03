import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const { optVatRate } = await import("./forms");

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
