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
