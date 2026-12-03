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
