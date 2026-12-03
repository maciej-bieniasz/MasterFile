import { dec, sum, type Decimal, type Num } from "../decimal";
import { metalPricePerGram } from "./metal";
import type { BusinessSettings, CalcSnapshot } from "./settings";

/** Czynniki korekty wartości z kalkulatora (A20:A27) i zakładki `ekspertyzy` (AA:AC). */
export const APPRAISAL_FACTORS = {
  antique: "Wyrób dawny / antyk",
  handmade: "Ręczna robota",
  brand: "Marka (np. Tiffany, Cartier)",
  intricate: "Misterna robota / skomplikowany projekt",
  condition: "Stan zachowania (bardzo dobry / idealny)",
  certificate: "Certyfikat (np. GIA, HRD)",
  historical: "Wartość historyczna / kolekcjonerska",
  rarity: "Rzadkość kamieni (np. naturalne fancy diamenty)",
} as const;
export type AppraisalFactor = keyof typeof APPRAISAL_FACTORS;

export interface AppraisalInput {
  /** Wartość kamieni w USD netto (kalkulator D2 + D5). */
  stonesUsd: Num;
  gold585Grams?: Num;
  gold750Grams?: Num;
  platinum950Grams?: Num;
  /** Koszt pracy jubilera w PLN (D18). */
  labour: Num;
  /** Korekty jako ułamki, np. { handmade: 0.1, intricate: 0.05 }. */
  adjustments?: Partial<Record<AppraisalFactor, Num>>;
  /** Marża jako ułamek (C29, domyślnie 0.3). */
  margin: Num;
}

export interface AppraisalResult {
  stonesValue: Decimal;
  metalValue: Decimal;
  /** Koszt bazowy (D19). */
  baseValue: Decimal;
  adjustmentsValue: Decimal;
  /** Kwota po korektach (D28). */
  adjustedValue: Decimal;
  marginValue: Decimal;
  /** Wartość rynkowa (D30). */
  marketValue: Decimal;
  /** Wartość komisowa (D31). */
  commissionValue: Decimal;
  /** Wartość lombardowa: przedział 40–60% wartości rynkowej (A34). */
  pawnValueRange: [Decimal, Decimal];
  /** Wartość odtworzeniowa: koszt odtworzenia +20% (A35). */
  replacementValue: Decimal;
}

/**
 * Wycena ekspertyza (kalkulator!A:E).
 * Poprawki: wartość złota 750 liczona (w arkuszu D16 = 0 na sztywno);
 * wartość platyny wliczona do kosztu bazowego (w arkuszu D17 pomijana w D19).
 */
export function appraise(
  input: AppraisalInput,
  snapshot: CalcSnapshot,
  settings: Pick<BusinessSettings, "commissionValueRatio">,
): AppraisalResult {
  const stonesValue = dec(input.stonesUsd).mul(dec(snapshot.usdPln));
  const g585 = dec(input.gold585Grams ?? 0);
  const g750 = dec(input.gold750Grams ?? 0);
  const pt = dec(input.platinum950Grams ?? 0);
  const metalValue = sum(
    g585.isZero() ? 0 : g585.mul(metalPricePerGram({ metal: "gold", fineness: 585 }, snapshot)),
    g750.isZero() ? 0 : g750.mul(metalPricePerGram({ metal: "gold", fineness: 750 }, snapshot)),
    pt.isZero() ? 0 : pt.mul(metalPricePerGram({ metal: "platinum", fineness: 950 }, snapshot)),
  );
  const baseValue = sum(stonesValue, metalValue, input.labour);
  const adjustmentsValue = Object.values(input.adjustments ?? {}).reduce<Decimal>(
    (acc, ratio) => acc.plus(baseValue.mul(dec(ratio))),
    dec(0),
  );
  const adjustedValue = baseValue.plus(adjustmentsValue);
  const marginValue = adjustedValue.mul(dec(input.margin));
  const marketValue = adjustedValue.plus(marginValue);
  return {
    stonesValue,
    metalValue,
    baseValue,
    adjustmentsValue,
    adjustedValue,
    marginValue,
    marketValue,
    commissionValue: marketValue.mul(dec(settings.commissionValueRatio)),
    pawnValueRange: [marketValue.mul("0.4"), marketValue.mul("0.6")],
    replacementValue: baseValue.mul("1.2"),
  };
}

export interface AppraisalRegisterInput {
  /** Kamień centralny + boczne w ct. */
  carat: Num;
  /** Wartość $/ct (Rapaport −30%). */
  usdPerCarat: Num;
  usdPln: Num;
  goldGrams: Num;
  /** Próba jako ułamek, np. 0.75. */
  fineness: Num;
  /** Cena złota USD/uncja trojańska. */
  goldUsdPerOunce: Num;
  labour: Num;
  margin: Num;
}

/** Wzór z zakładki `ekspertyzy`: V = (K + S + T) × (1 + U). */
export function appraisalRegisterValue(i: AppraisalRegisterInput) {
  const OUNCE_GRAMS = "31.1035";
  const stones = dec(i.carat).mul(dec(i.usdPerCarat)).mul(dec(i.usdPln));
  const pricePerGramUsd = dec(i.goldUsdPerOunce).div(OUNCE_GRAMS);
  const goldPerGramPln = pricePerGramUsd.mul(dec(i.fineness)).mul(dec(i.usdPln));
  const gold = goldPerGramPln.mul(dec(i.goldGrams));
  const base = sum(stones, gold, i.labour);
  return { stones, goldPerGramPln, gold, total: base.mul(dec(1).plus(dec(i.margin))) };
}
