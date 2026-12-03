import { dec, safeDiv, sum, type Decimal, type Num } from "../decimal";
import { metalCost, type MetalAlloy } from "./metal";
import type { BusinessSettings, CalcSnapshot } from "./settings";

/** Masy zlecenia pracowni (pipeline AI:AM). */
export interface OrderWeightsInput {
  /** Masa odlewu w g (AI). */
  castingGrams: Num | null;
  /** Masa gotowego wyrobu z kamieniami w g (AK). */
  finishedGrams: Num | null;
  /** Masa kamienia głównego w ct (N). */
  mainStoneCarat: Num | null;
  /** Łączna masa kamieni bocznych w ct (P). */
  sideStonesCarat: Num | null;
}

export interface OrderWeights {
  /** Masa kamieni w g (AJ = (N+P) × 0,2). */
  stonesGrams: Decimal;
  /** Masa metalu w gotowym wyrobie (AL = AK − AJ). */
  metalNetGrams: Decimal | null;
  /** Ubytek materiału (AM = (AI − AL) / AI). Jedna definicja dla wszystkich zleceń (poprawka B9). */
  materialLoss: Decimal | null;
}

export function orderWeights(
  input: OrderWeightsInput,
  settings: Pick<BusinessSettings, "caratToGram">,
): OrderWeights {
  const stonesGrams = sum(input.mainStoneCarat ?? 0, input.sideStonesCarat ?? 0).mul(
    dec(settings.caratToGram),
  );
  const metalNetGrams =
    input.finishedGrams === null ? null : dec(input.finishedGrams).minus(stonesGrams);
  const materialLoss =
    metalNetGrams === null || input.castingGrams === null
      ? null
      : safeDiv(dec(input.castingGrams).minus(metalNetGrams), input.castingGrams);
  return { stonesGrams, metalNetGrams, materialLoss };
}

export const COST_LINE_TYPES = [
  "main_stone",
  "side_stones",
  "metal",
  "design",
  "print3d",
  "casting",
  "setting",
  "finishing",
  "engraving",
  "rhodium",
  "certificate",
  "shipping",
  "warranty",
  "other",
] as const;
export type CostLineType = (typeof COST_LINE_TYPES)[number];

export interface CostLine {
  type: CostLineType;
  /** Kwota netto w PLN. */
  amountNet: Num;
}

export interface OrderCostInput {
  alloy: MetalAlloy;
  /** Masa odlewu (podstawa kosztu metalu, pipeline!AA = AI × cena próby). */
  castingGrams: Num | null;
  /** Złoto powierzone przez klienta: koszt metalu = 0 (pipeline!AR). */
  clientSuppliedMetal: boolean;
  /** Pozostałe pozycje kosztowe (kamienie, projekt, oprawa…), bez metalu. */
  costLines: CostLine[];
  /** Przychód netto z faktury (AE). */
  revenueNet: Num | null;
}

export interface OrderCostResult {
  metalCost: Decimal;
  totalCostNet: Decimal;
  grossProfit: Decimal | null;
  /** GM% jako ułamek (AU = AF / AE). */
  grossMargin: Decimal | null;
}

/** Koszt i marża zlecenia pracowni (pipeline AA, AD, AF, AU). */
export function orderCost(input: OrderCostInput, snapshot: CalcSnapshot): OrderCostResult {
  const metal =
    input.clientSuppliedMetal || input.castingGrams === null
      ? dec(0)
      : metalCost(input.castingGrams, input.alloy, snapshot);
  const totalCostNet = sum(metal, ...input.costLines.map((l) => l.amountNet));
  if (input.revenueNet === null) {
    return { metalCost: metal, totalCostNet, grossProfit: null, grossMargin: null };
  }
  const grossProfit = dec(input.revenueNet).minus(totalCostNet);
  return {
    metalCost: metal,
    totalCostNet,
    grossProfit,
    grossMargin: safeDiv(grossProfit, input.revenueNet),
  };
}

/** Netto z brutto (zastępuje wpisy typu `=4064/1.23`). */
export function netFromGross(gross: Num, vatRate: Num): Decimal {
  return dec(gross).div(dec(1).plus(dec(vatRate)));
}

export function grossFromNet(net: Num, vatRate: Num): Decimal {
  return dec(net).mul(dec(1).plus(dec(vatRate)));
}
