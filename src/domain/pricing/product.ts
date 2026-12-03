import { dec, safeDiv, sum, type Decimal, type Num } from "../decimal";
import { metalPricePerGram } from "./metal";
import { vatMultiplier, type CalcSnapshot } from "./settings";

export interface ProductCostInput {
  gold585Grams: Num | null;
  gold750Grams: Num | null;
  /** Pozostałe koszty netto PLN: kamienie, projekt, wykonanie, odlew, gwarancja. */
  otherCosts: Num[];
  /** Marża sugerowana: mnożnik kosztu brutto (biżuteria!R). */
  targetMultiplier: Num | null;
  /** Aktualna cena sprzedaży brutto (biżuteria!T/U). */
  salePriceGross: Num | null;
}

export interface ProductCostResult {
  goldCost: Decimal;
  costNet: Decimal;
  costGross: Decimal;
  suggestedPriceGross: Decimal | null;
  /** Marża rzeczywista = cena brutto / koszt brutto (biżuteria!S). */
  actualMultiplier: Decimal | null;
  profitNet: Decimal | null;
}

/**
 * Koszt i cena SKU (biżuteria na sprzedaż AB:AN, O, S, V). Cena złota z bieżącej
 * migawki zamiast ręcznie aktualizowanych komórek U13/U14 („Zaktualizować ceny zakupu złota!”).
 */
export function productCost(i: ProductCostInput, snapshot: CalcSnapshot): ProductCostResult {
  const goldCost = sum(
    i.gold585Grams ? dec(i.gold585Grams).mul(metalPricePerGram({ metal: "gold", fineness: 585 }, snapshot)) : 0,
    i.gold750Grams ? dec(i.gold750Grams).mul(metalPricePerGram({ metal: "gold", fineness: 750 }, snapshot)) : 0,
  );
  const costNet = sum(goldCost, ...i.otherCosts);
  const costGross = costNet.mul(vatMultiplier(snapshot));
  return {
    goldCost,
    costNet,
    costGross,
    suggestedPriceGross: i.targetMultiplier ? costGross.mul(dec(i.targetMultiplier)) : null,
    actualMultiplier: i.salePriceGross ? safeDiv(i.salePriceGross, costGross) : null,
    profitNet: i.salePriceGross ? dec(i.salePriceGross).div(vatMultiplier(snapshot)).minus(costNet) : null,
  };
}
