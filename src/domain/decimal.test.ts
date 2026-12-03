import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { Decimal, dec, moneyDiff, netFromGross, ratio, splitAmount } from "./decimal";

/** Kwota jako napis z dokładnie `dp` miejscami po przecinku (bez float). */
const amount = (max: bigint, dp = 2) =>
  fc.bigInt({ min: BigInt(0), max }).map((n) => new Decimal(n.toString()).div(new Decimal(10).pow(dp)).toFixed(dp));
const vat = fc.constantFrom("0", "0.05", "0.08", "0.23");
/** Kwota ze znakiem (także ujemna). */
const signed = (max: bigint) => fc.tuple(fc.boolean(), amount(max)).map(([neg, a]) => (neg && !dec(a).isZero() ? `-${a}` : a));

describe("netFromGross – netto z brutto", () => {
  it("zaokrągla połowę grosza w górę (float dawał o grosz mniej)", () => {
    // 0,04305 / 1,23 = 0,035 dokładnie → 0,04; Number(...)/1.23 dawało 0,03
    expect(netFromGross("0.04305", "0.23")).toBe("0.04");
    expect(netFromGross("0.21525", "0.23")).toBe("0.18");
  });
  it("nie gubi grosza przy bardzo dużych kwotach", () => {
    expect(netFromGross("99999999999999.99", "0.23")).toBe("81300813008130.07");
  });
  it("przypadki brzegowe: zero, VAT 0, brak wartości", () => {
    expect(netFromGross("0", "0.23")).toBe("0.00");
    expect(netFromGross("123.45", "0")).toBe("123.45");
    expect(netFromGross(null, "0.23")).toBeNull();
    expect(netFromGross("", "0.23")).toBeNull();
    expect(netFromGross("100", null)).toBe("81.30"); // domyślny VAT 23%
  });
  it("kwota ujemna (korekta) – połowa zaokrąglana od zera", () => {
    expect(netFromGross("-1.005", "0")).toBe("-1.01");
    expect(netFromGross("-123", "0.23")).toBe("-100.00");
  });
  it("odrzuca VAT spoza zakresu 0–1 zamiast zwracać Infinity lub zawyżone netto", () => {
    expect(() => netFromGross("100", "-1")).toThrow(/VAT/);
    expect(() => netFromGross("100", "-0.5")).toThrow(/VAT/);
    expect(() => netFromGross("100", "1.5")).toThrow(/VAT/);
    expect(netFromGross("100", "1")).toBe("50.00");
  });
  it("property: netto × (1 + VAT) różni się od brutto najwyżej o pół grosza × (1 + VAT)", () => {
    fc.assert(
      fc.property(amount(BigInt("9999999999999999")), vat, (g, v) => {
        const net = netFromGross(g, v)!;
        const back = dec(net).mul(dec(1).plus(v));
        expect(back.minus(g).abs().lte(dec("0.005").mul(dec(1).plus(v)))).toBe(true);
        expect(net).toMatch(/^\d+\.\d{2}$/);
      }),
    );
  });
  it("property: dla VAT 0 netto = brutto", () => {
    fc.assert(fc.property(amount(BigInt("9999999999999999")), (g) => {
      expect(netFromGross(g, "0")).toBe(g);
    }));
  });
});

describe("moneyDiff – różnica kwot", () => {
  it("nie gubi grosza przy dużych kwotach (float: …97)", () => {
    expect(moneyDiff("99999999999999.99", "0.01")).toBe("99999999999999.98");
  });
  it("zaokrągla połowę grosza w górę", () => {
    expect(moneyDiff("1.015", "0")).toBe("1.02");
  });
  it("liczy na kwotach zaokrąglonych do grosza – zgodnie z tym, co zapisuje baza", () => {
    expect(moneyDiff("899.995", "1000.01")).toBe("-100.01"); // 900,00 − 1000,01
  });
    it("brak wartości liczy jako 0", () => {
    expect(moneyDiff(null, "5")).toBe("-5.00");
    expect(moneyDiff("5", "")).toBe("5.00");
  });
  it("property: a − b + b = a (z dokładnością do grosza) i różnica ujemna działa", () => {
    fc.assert(
      fc.property(signed(BigInt("1000000000000000")), signed(BigInt("1000000000000000")), (a, b) => {
        expect(dec(moneyDiff(a, b)).plus(b).toFixed(2)).toBe(dec(a).toFixed(2));
        expect(moneyDiff(a, b)).toBe(dec(moneyDiff(b, a)).neg().toFixed(2));
      }),
    );
  });
});

describe("ratio – udział (marża)", () => {
  it("zwraca null przy zerowym lub pustym mianowniku", () => {
    expect(ratio("10", "0")).toBeNull();
    expect(ratio("10", null)).toBeNull();
    expect(ratio(null, "10")).toBeNull();
    expect(ratio("10", "")).toBeNull();
  });
  it("zerowy licznik to marża 0, nie brak marży", () => {
    expect(ratio("0", "100")).toBe("0.000000");
  });
  it("6 miejsc po przecinku, połowa w górę", () => {
    expect(ratio("1", "3")).toBe("0.333333");
    expect(ratio("2", "3")).toBe("0.666667");
    expect(ratio("-250", "1000")).toBe("-0.250000");
  });
  it("property: ratio(a, b) × b ≈ a", () => {
    fc.assert(
      fc.property(signed(BigInt("1000000000000")), signed(BigInt("1000000000000")).filter((b) => !dec(b).isZero()), (a, b) => {
        const r = dec(ratio(a, b)!);
        expect(r.mul(b).minus(a).abs().lte(dec("0.0000005").mul(dec(b).abs()))).toBe(true);
      }),
    );
  });
});

describe("splitAmount – rozdział kwoty wg wag (metoda największej reszty)", () => {
  it("nie daje ujemnego udziału przy zaokrągleniach (100,01 na 1 ct, 1 ct, brak masy)", () => {
    expect(splitAmount("100.01", ["1", "1", "0"])).toEqual(["50.01", "50.00", "0.00"]);
  });
  it("bez wag → po równo, reszta groszy od pierwszego", () => {
    expect(splitAmount("100", ["0", "0", "0"])).toEqual(["33.34", "33.33", "33.33"]);
  });
  it("jeden element dostaje całość; pusta lista → pusta", () => {
    expect(splitAmount("4059.96", ["1"])).toEqual(["4059.96"]);
    expect(splitAmount("10", [])).toEqual([]);
  });
  it("proporcjonalnie do masy", () => {
    expect(splitAmount("4059.96", ["1", "0.5"])).toEqual(["2706.64", "1353.32"]);
  });
  it("property: suma = kwota co do grosza, udziały ≥ 0 i różnią się od dokładnego udziału < 1 gr", () => {
    const weight = fc.oneof(fc.constant("0"), amount(BigInt("100000"), 3));
    fc.assert(
      fc.property(amount(BigInt("100000000000")), fc.array(weight, { minLength: 1, maxLength: 12 }), (total, ws) => {
        const parts = splitAmount(total, ws);
        expect(parts).toHaveLength(ws.length);
        expect(sumAll(parts).toFixed(2)).toBe(dec(total).toFixed(2));
        const tw = sumAll(ws);
        parts.forEach((x, i) => {
          expect(dec(x).gte(0)).toBe(true);
          const exact = tw.isZero() ? dec(total).div(ws.length) : dec(total).mul(ws[i]).div(tw);
          expect(dec(x).minus(exact).abs().lt("0.01")).toBe(true);
        });
      }),
    );
  });
});

const sumAll = (xs: string[]) => xs.reduce((a, x) => a.plus(x), dec(0));
