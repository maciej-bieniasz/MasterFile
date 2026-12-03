import { dec, sum, type Decimal, type Num } from "../decimal";
import { vatMultiplier, type CalcSnapshot } from "./settings";

/* ------------------------------------------------------------------ */
/* Zakup kamienia (sprzedaż 2025/2026: C = D × kurs, K = J − C)        */
/* ------------------------------------------------------------------ */

export interface StonePurchaseInput {
  /** Cena kamienia w walucie zakupu, bez wysyłki. */
  price: Num;
  /** Koszt wysyłki w walucie zakupu (w arkuszu doklejany do ceny, np. +14.99). */
  shippingFee?: Num;
  /** Kurs waluty → PLN zapisany przy zakupie (1 dla PLN). */
  fxRate: Num;
}

export function stonePurchaseCostPln(p: StonePurchaseInput): Decimal {
  return sum(p.price, p.shippingFee ?? 0).mul(dec(p.fxRate));
}

export function stoneSaleProfit(revenueNet: Num, costPln: Num): Decimal {
  return dec(revenueNet).minus(dec(costPln));
}

/* ------------------------------------------------------------------ */
/* Wycena kamienia do sprzedaży (wycena diamentu – kalkulator)         */
/* ------------------------------------------------------------------ */

export interface StoneRetailInput {
  /** Cena zakupu w USD (A). */
  priceUsd: Num;
  /** Mnożnik marży (B). */
  multiplier: Num;
  /** Dostawa w USD (C). */
  deliveryUsd: Num;
}

/** D = A×B + C; I = D × kurs; J = I × VAT. W arkuszu J2 używało C20 zamiast C2 (B13). */
export function stoneRetailPrice(i: StoneRetailInput, snapshot: CalcSnapshot) {
  const netUsd = dec(i.priceUsd).mul(dec(i.multiplier)).plus(dec(i.deliveryUsd));
  const netPln = netUsd.mul(dec(snapshot.usdPln));
  const costPln = sum(i.priceUsd, i.deliveryUsd).mul(dec(snapshot.usdPln));
  return {
    netUsd,
    grossUsd: netUsd.mul(vatMultiplier(snapshot)),
    netPln,
    grossPln: netPln.mul(vatMultiplier(snapshot)),
    profitPln: netPln.minus(costPln),
  };
}

/* ------------------------------------------------------------------ */
/* Skup złota                                                          */
/* ------------------------------------------------------------------ */

export interface BuybackLine {
  /** Próba w promilach (999, 750, 585, 500, 375, 333). */
  fineness: number;
  grams: Num;
}

export interface BuybackInput {
  lines: BuybackLine[];
  /** Cena 999/g PLN (NBP). */
  gold999PerGram: Num;
  /** Współczynnik skupu (domyślnie 0,9). */
  buyRatio: Num;
}

/**
 * Wartość złota od klienta. Arkusz przelicza masę na „czyste” dzieląc przez 999
 * (F = E × próba/999), a ceny skupu za gram liczy przez ×0,750 / ×0,585.
 * Tu konsekwentnie: zawartość czystego złota = masa × próba/1000.
 */
export function goldBuyback(i: BuybackInput) {
  const fineGrams = sum(...i.lines.map((l) => dec(l.grams).mul(l.fineness).div(1000)));
  const marketValue = fineGrams.mul(dec(i.gold999PerGram));
  return {
    fineGrams,
    marketValue,
    buyPrice: marketValue.mul(dec(i.buyRatio)),
    pricePerGramByFineness: (fineness: number) =>
      dec(i.gold999PerGram).mul(fineness).div(1000).mul(dec(i.buyRatio)),
  };
}

/* ------------------------------------------------------------------ */
/* Catawiki                                                            */
/* ------------------------------------------------------------------ */

export interface CatawikiSettings {
  /** Progi opłaty stałej: cena w EUR od → opłata w EUR (catawiki G4:H10). */
  fixedFeeTiers: { fromEur: Num; feeEur: Num }[];
  /** Prowizja Catawiki od ceny (12,5%). */
  commissionRate: Num;
  /** VAT od opłat Catawiki. */
  vatRate: Num;
  /** Prowizja własna (Ekspert Diamentów) od ceny. */
  ownCommissionRate: Num;
  eurPln: Num;
}

export const DEFAULT_CATAWIKI_TIERS = [
  { fromEur: 0, feeEur: 0 },
  { fromEur: 25, feeEur: "0.75" },
  { fromEur: 75, feeEur: 1 },
  { fromEur: 150, feeEur: 2 },
  { fromEur: 300, feeEur: 3 },
  { fromEur: 500, feeEur: 5 },
  { fromEur: 1000, feeEur: 10 },
];

function fixedFeeEur(priceEur: Decimal, tiers: CatawikiSettings["fixedFeeTiers"]): Decimal {
  let fee = dec(0);
  for (const t of [...tiers].sort((a, b) => dec(a.fromEur).cmp(dec(b.fromEur)))) {
    if (priceEur.gte(dec(t.fromEur))) fee = dec(t.feeEur);
  }
  return fee;
}

/** Kwota do wypłaty dla sprzedawcy z ceny sprzedaży (catawiki A:B). */
export function catawikiPayout(salePricePln: Num, s: CatawikiSettings) {
  const price = dec(salePricePln);
  const fixedFee = fixedFeeEur(price.div(dec(s.eurPln)), s.fixedFeeTiers).mul(dec(s.eurPln));
  const feeNet = price.mul(dec(s.commissionRate)).plus(fixedFee);
  const feeGross = feeNet.mul(dec(1).plus(dec(s.vatRate)));
  const ownCommission = price.mul(dec(s.ownCommissionRate));
  return { fixedFee, feeNet, feeGross, ownCommission, payout: price.minus(feeGross).minus(ownCommission) };
}

/**
 * Cena wystawienia, przy której sprzedawca dostanie docelową kwotę (catawiki D:E).
 * Arkusz liczył `(cel + opłata×(1+VAT)) / (1 − 0,225×(1+VAT))`, czyli doliczał VAT także
 * do prowizji własnej. Kontrola E25 pokazywała wtedy 154 772 zł zamiast celu 150 000 zł (B21).
 * Tu prowizja własna jest bez VAT, spójnie z kalkulatorem wypłaty.
 */
export function catawikiListingPrice(targetPayoutPln: Num, s: CatawikiSettings) {
  const target = dec(targetPayoutPln);
  const vat = dec(1).plus(dec(s.vatRate));
  const denom = dec(1).minus(dec(s.commissionRate).mul(vat)).minus(dec(s.ownCommissionRate));
  // Opłata stała zależy od ceny: iterujemy do ustalenia progu (zbiega w 1–2 krokach).
  let fixedFee = dec(0);
  let price = target.div(denom);
  for (let i = 0; i < 5; i++) {
    fixedFee = fixedFeeEur(price.div(dec(s.eurPln)), s.fixedFeeTiers).mul(dec(s.eurPln));
    const next = target.plus(fixedFee.mul(vat)).div(denom);
    if (next.eq(price)) break;
    price = next;
  }
  return { listingPricePln: price, listingPriceEur: price.div(dec(s.eurPln)), check: catawikiPayout(price, s) };
}
