import Decimal from "decimal.js";

/**
 * Arytmetyka dziesiętna dla kwot, kursów i mas (NFR-14).
 * Żadnych obliczeń finansowych na `number`: wejście konwertujemy przez `dec()`.
 */
Decimal.set({ precision: 34, rounding: Decimal.ROUND_HALF_UP });

export type Num = Decimal.Value;
export { Decimal };

export const dec = (v: Num | null | undefined): Decimal =>
  v === null || v === undefined || v === "" ? new Decimal(0) : new Decimal(v);

export const sum = (...values: Num[]): Decimal =>
  values.reduce<Decimal>((acc, v) => acc.plus(dec(v)), new Decimal(0));

/** Kwota w PLN zaokrąglona do grosza (prezentacja i zapis wyniku końcowego). */
export const pln = (v: Num): Decimal => dec(v).toDecimalPlaces(2);

/** Bezpieczne dzielenie: przy zerowym mianowniku zwraca null zamiast #DIV/0! (B14). */
export const safeDiv = (a: Num, b: Num): Decimal | null => {
  const d = dec(b);
  return d.isZero() ? null : dec(a).div(d);
};

const blank = (v: Num | null | undefined) => v === null || v === undefined || v === "";

/** Netto z brutto: brutto / (1 + VAT), do grosza (połowa w górę). Brak brutto → null; brak VAT → 23%. */
export const netFromGross = (gross: Num | null | undefined, vatRate: Num | null | undefined): string | null => {
  if (blank(gross)) return null;
  const vat = blank(vatRate) ? dec("0.23") : dec(vatRate);
  if (vat.lt(0) || vat.gt(1)) throw new RangeError(`Stawka VAT spoza zakresu 0–1: ${vat.toString()}`);
  return dec(gross).div(vat.plus(1)).toFixed(2);
};

/** Różnica kwot a − b do grosza. Składniki najpierw zaokrąglane do grosza – tak, jak zapisuje je baza (numeric(14,2)). */
export const moneyDiff = (a: Num | null | undefined, b: Num | null | undefined): string => pln(dec(a)).minus(pln(dec(b))).toFixed(2);

/** Udział a / b (np. marża) z `dp` miejscami; null, gdy brak licznika lub mianownik pusty/zerowy. */
export const ratio = (a: Num | null | undefined, b: Num | null | undefined, dp = 6): string | null =>
  blank(a) ? null : (safeDiv(dec(a), dec(b))?.toFixed(dp) ?? null);

/**
 * Rozdział kwoty na części proporcjonalnie do wag, do grosza, metodą największej reszty:
 * suma części = kwota, żadna część nie jest ujemna (przy kwocie ≥ 0), każda różni się od dokładnego udziału < 1 gr.
 * Bez wag (same zera) – po równo. Remisy reszt rozstrzyga kolejność.
 */
export const splitAmount = (total: Num, weights: Num[]): string[] => {
  if (!weights.length) return [];
  const cents = dec(total).mul(100).toDecimalPlaces(0);
  const sign = cents.isNegative() ? -1 : 1;
  const abs = cents.abs();
  const ws = weights.map((w) => dec(w));
  const sumW = sum(...ws);
  const shares = sumW.isZero() ? ws.map(() => abs.div(ws.length)) : ws.map((w) => abs.mul(w).div(sumW));
  const base = shares.map((s) => s.floor());
  let rest = abs.minus(sum(...base)).toNumber(); // liczba groszy do rozdania: całkowita, < liczby części
  const order = shares.map((s, i) => ({ i, frac: s.minus(base[i]) })).sort((a, b) => b.frac.comparedTo(a.frac) || a.i - b.i);
  for (const { i } of order) {
    if (rest <= 0) break;
    base[i] = base[i].plus(1);
    rest--;
  }
  return base.map((c) => c.mul(sign).div(100).toFixed(2));
};
