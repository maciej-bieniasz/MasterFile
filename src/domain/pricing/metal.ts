import { dec, type Decimal, type Num } from "../decimal";
import type { CalcSnapshot } from "./settings";

export type MetalAlloy =
  | { metal: "gold"; fineness: 333 | 375 | 500 | 585 | 750 | 999 }
  | { metal: "platinum"; fineness: 950 | 999 };

/**
 * Przyjmuje próbę tak, jak jest zapisana w arkuszu (585, 750, 950).
 * 950 to platyna: w arkuszu brak jej wiersza w kalkulator!S:U, więc koszt metalu wynosił 0 (B6).
 */
export function alloyFromCode(code: number): MetalAlloy {
  if (code === 950) return { metal: "platinum", fineness: 950 };
  if ([333, 375, 500, 585, 750, 999].includes(code)) {
    return { metal: "gold", fineness: code as 333 | 375 | 500 | 585 | 750 | 999 };
  }
  throw new Error(`Nieobsługiwana próba metalu: ${code}`);
}

/**
 * Cena 1 g metalu danej próby = cena 999/g × próba/1000
 * (kalkulator U13 = T12/T13, czyli 5900/10 × 0,75 = 442,50).
 */
export function metalPricePerGram(alloy: MetalAlloy, snapshot: CalcSnapshot): Decimal {
  const base =
    alloy.metal === "gold" ? snapshot.gold999PerGram : snapshot.platinum999PerGram;
  if (base === undefined || base === null || dec(base).isZero()) {
    throw new Error(
      alloy.metal === "platinum"
        ? "Brak ceny platyny w parametrach: uzupełnij ją ręcznie przed wyceną."
        : "Brak ceny złota w parametrach.",
    );
  }
  return dec(base).mul(alloy.fineness).div(1000);
}

/** Koszt metalu = masa × cena próby. */
export function metalCost(grams: Num, alloy: MetalAlloy, snapshot: CalcSnapshot): Decimal {
  return dec(grams).mul(metalPricePerGram(alloy, snapshot));
}
