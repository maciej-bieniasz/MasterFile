import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { nodeText, sortKeyOf } from "./sort-key";

describe("sortKeyOf", () => {
  it("rozpoznaje kwoty, procenty i jednostki w polskim zapisie", () => {
    expect(sortKeyOf("1 234,56 zł")).toBe(1234.56);
    expect(sortKeyOf("1 769 968,26 zł")).toBe(1769968.26);
    expect(sortKeyOf("-32 140,00 zł")).toBe(-32140);
    expect(sortKeyOf("33,4%")).toBe(33.4);
    expect(sortKeyOf("0,52 ct")).toBe(0.52);
    expect(sortKeyOf("4,35 g")).toBe(4.35);
  });

  it("zamienia daty na liczby, żeby sortowały się chronologicznie", () => {
    const a = sortKeyOf("02.12.2026") as number;
    const b = sortKeyOf("15.09.2026") as number;
    const c = sortKeyOf("2026-12-02") as number;
    expect(a).toBeGreaterThan(b);
    expect(a).toBe(c);
    expect(sortKeyOf("02.12.2026, 14:05:00")).toBeGreaterThan(a);
  });

  it("puste i myślniki to null (na koniec), reszta to tekst", () => {
    expect(sortKeyOf("–")).toBeNull();
    expect(sortKeyOf("")).toBeNull();
    expect(sortKeyOf(null)).toBeNull();
    expect(sortKeyOf("PR-2026-0012")).toBe("pr-2026-0012");
    expect(sortKeyOf("Łódź")).toBe("łódź");
  });

  it("wyciąga tekst z elementów React", () => {
    const el = createElement("span", null, createElement("b", null, "W produkcji"), " · ", 12);
    expect(nodeText(el)).toBe("W produkcji  ·  12");
  });
});
