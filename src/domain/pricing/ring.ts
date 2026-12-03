import { dec, safeDiv, sum, type Decimal, type Num } from "../decimal";
import { marginMultiplier, type MarginRuleSet, type StoneCategory } from "./margin";
import { metalPricePerGram } from "./metal";
import { vatMultiplier, type BusinessSettings, type CalcSnapshot } from "./settings";

/**
 * Wycena pierścionka na zamówienie, kalkulator!G:Q.
 *
 * - `I`: „marża 100%” (G:H). Wszystkie koszty × 2 × VAT.
 * - `II`: „pracownia – marża w surowcu” (J:K). Kamienie × mnożnik reguły,
 *   złoto × 2, robocizna po kosztach + stała marża.
 * - `workshop`: „wycena – pracownia” (P:Q). Jak II, ale złoto × 1,5.
 *   W arkuszu Q13 miało ×1,4 (B2), a Q20 liczyło koszt złota z pustych komórek X13/X14 (B1).
 */
export type RingQuoteVariant = "I" | "II" | "workshop";

export interface StoneInput {
  category: StoneCategory;
  /** Masa w ct (dla reguły marży); null dla kategorii bez przedziałów (melee, gemstones). */
  carat: Num | null;
  /** Cena zakupu netto w USD. */
  priceUsd: Num;
}

export interface RingQuoteInput {
  variant: RingQuoteVariant;
  centerStone?: StoneInput | null;
  sideStones?: StoneInput | null;
  gold585Grams?: Num;
  gold750Grams?: Num;
  /** Projekt + wydruk 3D (H24). */
  design: Num;
  /** Odlew (H25). */
  casting: Num;
  /** Wykonanie: oprawa + wykończenie (H26). */
  setting: Num;
  /** Rodowanie (H27). */
  rhodium?: Num;
  /** Nadpisanie mnożników reguł (np. rabat B2B). */
  centerMultiplierOverride?: Num;
  sideMultiplierOverride?: Num;
}

export interface RingQuoteLine {
  label: string;
  cost: Decimal;
  price: Decimal;
}

export interface RingQuoteResult {
  variant: RingQuoteVariant;
  lines: RingQuoteLine[];
  /** Koszty netto (H17 / K21 / Q20). */
  costNet: Decimal;
  /** Cena netto (przed VAT). */
  priceNet: Decimal;
  /** Kwota total brutto (H16 / K20 / Q19). */
  priceGross: Decimal;
  /** Zysk netto (H18 / K22 / Q21). */
  profitNet: Decimal;
  grossMargin: Decimal | null;
}

export function quoteRing(
  input: RingQuoteInput,
  snapshot: CalcSnapshot,
  settings: BusinessSettings,
  rules?: MarginRuleSet,
): RingQuoteResult {
  const usd = dec(snapshot.usdPln);
  const p585 = metalPricePerGram({ metal: "gold", fineness: 585 }, snapshot);
  const p750 = metalPricePerGram({ metal: "gold", fineness: 750 }, snapshot);

  const stoneLine = (label: string, stone: StoneInput | null | undefined, override?: Num) => {
    if (!stone) return null;
    const cost = dec(stone.priceUsd).mul(usd);
    const mult =
      input.variant === "I"
        ? dec(1)
        : override !== undefined
          ? dec(override)
          : marginMultiplier(stone.category, stone.carat, rules);
    return { label, cost, price: cost.mul(mult) };
  };

  const goldMarkup =
    input.variant === "I"
      ? dec(1)
      : input.variant === "II"
        ? dec(settings.ringIIGoldMarkup)
        : dec(settings.workshopGoldMarkup);

  const gold585Cost = dec(input.gold585Grams ?? 0).mul(p585);
  const gold750Cost = dec(input.gold750Grams ?? 0).mul(p750);

  const lines: RingQuoteLine[] = [
    stoneLine("Kamień centralny", input.centerStone, input.centerMultiplierOverride),
    stoneLine("Kamienie boczne", input.sideStones, input.sideMultiplierOverride),
    { label: "Złoto 585", cost: gold585Cost, price: gold585Cost.mul(goldMarkup) },
    { label: "Złoto 750", cost: gold750Cost, price: gold750Cost.mul(goldMarkup) },
    { label: "Projekt + wydruk 3D", cost: dec(input.design), price: dec(input.design) },
    { label: "Odlew", cost: dec(input.casting), price: dec(input.casting) },
    { label: "Wykonanie (oprawa + wykończenie)", cost: dec(input.setting), price: dec(input.setting) },
    { label: "Rodowanie", cost: dec(input.rhodium ?? 0), price: dec(input.rhodium ?? 0) },
  ].filter((l): l is RingQuoteLine => l !== null);

  const costNet = sum(...lines.map((l) => l.cost));
  const priceNet =
    input.variant === "I"
      ? costNet.mul(dec(settings.ringIMarkup))
      : sum(...lines.map((l) => l.price), settings.workshopFixedMargin);
  const priceGross = priceNet.mul(vatMultiplier(snapshot));
  const profitNet = priceNet.minus(costNet);

  return {
    variant: input.variant,
    lines,
    costNet,
    priceNet,
    priceGross,
    profitNet,
    grossMargin: safeDiv(profitNet, priceNet),
  };
}
