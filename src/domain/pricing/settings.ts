import { dec, type Decimal, type Num } from "../decimal";

/**
 * Migawka parametrów użytych w wyliczeniu (FR-13). Każdy zapisany rekord
 * przechowuje kopię, dzięki czemu wynik jest odtwarzalny po latach.
 */
export interface CalcSnapshot {
  /** Kurs USD/PLN. */
  usdPln: Num;
  /** Kurs EUR/PLN. */
  eurPln: Num;
  /** Cena złota próby 999 za 1 g w PLN. */
  gold999PerGram: Num;
  /** Cena platyny próby 999 za 1 g w PLN (NBP nie publikuje: wartość ręczna). */
  platinum999PerGram?: Num;
  /** Stawka VAT jako ułamek, np. 0.23. */
  vatRate: Num;
}

/** Stałe biznesowe, dziś rozsiane po formułach arkusza (rozdz. 8.4 analizy). */
export interface BusinessSettings {
  /** 1 ct = 0,2 g (pipeline!AJ). */
  caratToGram: Num;
  /** Domyślny termin zlecenia w dniach (pipeline!W). */
  defaultDeadlineDays: number;
  /** Mnożnik ceny złota w wycenie wariantu I („marża 100%”, kalkulator H14). */
  ringIMarkup: Num;
  /** Narzut na złoto w wariancie II (kalkulator K12/K13: ×2). */
  ringIIGoldMarkup: Num;
  /** Narzut na złoto w wariancie „pracownia” (kalkulator Q12: ×1.5; Q13 miało ×1.4, poprawka B2). */
  workshopGoldMarkup: Num;
  /** Stała marża kwotowa w wariancie II i „pracownia” (kalkulator H29). */
  workshopFixedMargin: Num;
  /** Współczynnik skupu złota względem ceny 999 (skup złota B1). */
  buybackRatio: Num;
  /** Wartość komisowa jako ułamek wartości rynkowej (kalkulator C31). */
  commissionValueRatio: Num;
  /** Progi oceny zysku brutto zlecenia (kalkulator M9:M12). */
  grossProfitThresholds: { low: Num; standard: Num; high: Num };
  /** Obrączki: narzut na złoto w wariancie „marża w materiale” (obrączki!C13: ×1,5). */
  bandsGoldMarkup: Num;
  /** Obrączki: stała marża kwotowa w wariancie „marża w materiale” (obrączki!C35). */
  bandsFixedMargin: Num;
  /** Obrączki: mnożnik całości w wariancie „marża ×1,5” (obrączki!F16). */
  bandsTotalMarkup: Num;
  /** Ubytek złota przy odlewie (obrączki!C11: ×1,1). */
  castingLoss: Num;
}

export const DEFAULT_SETTINGS: BusinessSettings = {
  caratToGram: "0.2",
  defaultDeadlineDays: 35,
  ringIMarkup: 2,
  ringIIGoldMarkup: 2,
  workshopGoldMarkup: "1.5",
  workshopFixedMargin: 200,
  buybackRatio: "0.9",
  commissionValueRatio: "0.7",
  grossProfitThresholds: { low: 3000, standard: 7000, high: 20000 },
  bandsGoldMarkup: "1.5",
  bandsFixedMargin: 600,
  bandsTotalMarkup: "1.5",
  castingLoss: "0.1",
};

export const vatMultiplier = (s: Pick<CalcSnapshot, "vatRate">): Decimal =>
  dec(1).plus(dec(s.vatRate));
