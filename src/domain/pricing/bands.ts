import { dec, safeDiv, sum, type Decimal, type Num } from "../decimal";
import { marginMultiplier, type MarginRuleSet, type StoneCategory } from "./margin";
import { metalPricePerGram } from "./metal";
import { vatMultiplier, type BusinessSettings, type CalcSnapshot } from "./settings";

export type BandsVariant = "material" | "total";

export interface BandsInput {
  variant: BandsVariant;
  /** Kamienie (np. cyrkonie/diamenty w obrączce): cena zakupu netto USD i kategoria do mnożnika. */
  stonesUsd: Num;
  stonesCategory: StoneCategory;
  gold585Grams: Num;
  gold750Grams: Num;
  making: Num;
  engraving: Num;
  rhodium: Num;
  stoneSetting: Num;
  matting: Num;
}

export interface BandsResult {
  variant: BandsVariant;
  stonesCostPln: Decimal;
  goldCost: Decimal;
  goldCostWithLoss: Decimal;
  labour: Decimal;
  costNet: Decimal;
  priceNet: Decimal;
  priceGross: Decimal;
  profitNet: Decimal;
  grossMargin: Decimal | null;
}

/**
 * Wycena obrączek (zakładka `obrączki`).
 * - „marża w materiale” (B:C): (kamienie × mnożnik + złoto × 1,5 + robocizna + marża kwotowa) × VAT,
 * - „marża ×1,5” (E:F): (kamienie + złoto z ubytkiem + robocizna) × 1,5 × VAT.
 * Poprawki względem arkusza: cena złota z jednego źródła (U13/U14 były wpisywane ręcznie),
 * koszt w wariancie ×1,5 bez podwójnie liczonego graweru (F19 sumowało F12 dwa razy).
 */
export function quoteBands(
  i: BandsInput,
  snapshot: CalcSnapshot,
  settings: Pick<BusinessSettings, "bandsGoldMarkup" | "bandsFixedMargin" | "bandsTotalMarkup" | "castingLoss">,
  rules?: MarginRuleSet,
): BandsResult {
  const stonesCostPln = dec(i.stonesUsd).mul(dec(snapshot.usdPln));
  const goldCost = sum(
    dec(i.gold585Grams).mul(metalPricePerGram({ metal: "gold", fineness: 585 }, snapshot)),
    dec(i.gold750Grams).mul(metalPricePerGram({ metal: "gold", fineness: 750 }, snapshot)),
  );
  const goldCostWithLoss = goldCost.mul(dec(1).plus(dec(settings.castingLoss)));
  const labour = sum(i.making, i.engraving, i.rhodium, i.stoneSetting, i.matting);
  const costNet = sum(stonesCostPln, goldCostWithLoss, labour);
  let priceNet: Decimal;
  if (i.variant === "material") {
    const stonesPrice = stonesCostPln.isZero() ? dec(0) : stonesCostPln.mul(marginMultiplier(i.stonesCategory, null, rules));
    priceNet = sum(stonesPrice, goldCost.mul(dec(settings.bandsGoldMarkup)), labour, settings.bandsFixedMargin);
  } else {
    priceNet = costNet.mul(dec(settings.bandsTotalMarkup));
  }
  const profitNet = priceNet.minus(costNet);
  return {
    variant: i.variant,
    stonesCostPln,
    goldCost,
    goldCostWithLoss,
    labour,
    costNet,
    priceNet,
    priceGross: priceNet.mul(vatMultiplier(snapshot)),
    profitNet,
    grossMargin: safeDiv(profitNet, priceNet),
  };
}
