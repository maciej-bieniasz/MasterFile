import { dec, type Decimal, type Num } from "../decimal";

/**
 * Kategorie kamieni z formuł IFS (kalkulator H30/H31, obrączki C36/C37) i zakładki `marża`.
 */
export const STONE_CATEGORIES = [
  "natural",
  "lab",
  "fancy_natural",
  "fancy_lab",
  "melee_natural",
  "melee_lab",
  "gemstone_big_three",
  "gemstone",
] as const;
export type StoneCategory = (typeof STONE_CATEGORIES)[number];

export const STONE_CATEGORY_LABELS: Record<StoneCategory, string> = {
  natural: "naturalne",
  lab: "laboratoryjne",
  fancy_natural: "barwne naturalne",
  fancy_lab: "barwne laboratoryjne",
  melee_natural: "melee naturalne",
  melee_lab: "melee LG",
  gemstone_big_three: "gemstones – big three",
  gemstone: "gemstones",
};

export interface MarginRule {
  category: StoneCategory;
  /** Przedział masy w ct, od (włącznie). null = bez dolnej granicy. */
  caratFrom: Num | null;
  /** Przedział masy w ct, do (włącznie). null = bez górnej granicy. */
  caratTo: Num | null;
  /** Mnożnik detaliczny (cena zakupu × mnożnik). */
  multiplier: Num;
}

export interface MarginRuleSet {
  version: string;
  validFrom: string;
  rules: MarginRule[];
}

/**
 * Wersja startowa reguł = formuła IFS z kalkulator!H30.
 * Rozbieżności z H31 i z kolumnami zakładki `marża` są pytaniem otwartym Q2.
 * Admin zatwierdza ostateczną wersję przy imporcie (FR-22).
 *
 * Arkusz ma luki między przedziałami (np. 0.49 → 0.5 ct). Tutaj przedziały są
 * ciągłe: górna granica „0.49” oznacza wszystko poniżej 0.5 ct.
 */
export const INITIAL_MARGIN_RULES: MarginRuleSet = {
  version: "2026-12-arkusz-H30",
  validFrom: "2026-01-01",
  rules: [
    { category: "fancy_lab", caratFrom: null, caratTo: "0.4999", multiplier: "5.5" },
    { category: "fancy_lab", caratFrom: "0.5", caratTo: null, multiplier: 4 },
    { category: "fancy_natural", caratFrom: null, caratTo: "0.2999", multiplier: "2.7" },
    { category: "fancy_natural", caratFrom: "0.3", caratTo: "0.6999", multiplier: "1.7" },
    { category: "fancy_natural", caratFrom: "0.7", caratTo: "1.4999", multiplier: "1.6" },
    { category: "fancy_natural", caratFrom: "1.5", caratTo: null, multiplier: "1.2" },
    { category: "lab", caratFrom: null, caratTo: "0.4999", multiplier: "5.5" },
    { category: "lab", caratFrom: "0.5", caratTo: null, multiplier: 4 },
    { category: "natural", caratFrom: null, caratTo: "0.2999", multiplier: "2.7" },
    { category: "natural", caratFrom: "0.3", caratTo: "0.6999", multiplier: "1.7" },
    { category: "natural", caratFrom: "0.7", caratTo: "1.4999", multiplier: "1.6" },
    { category: "natural", caratFrom: "1.5", caratTo: null, multiplier: "1.2" },
    { category: "melee_natural", caratFrom: null, caratTo: null, multiplier: 3 },
    { category: "melee_lab", caratFrom: null, caratTo: null, multiplier: 4 },
    { category: "gemstone_big_three", caratFrom: null, caratTo: null, multiplier: 2 },
    { category: "gemstone", caratFrom: null, caratTo: null, multiplier: 3 },
  ],
};

/** Mnożnik marży dla kategorii i masy kamienia (zastępuje IFS z H30/H31). */
export function marginMultiplier(
  category: StoneCategory,
  carat: Num | null,
  ruleSet: MarginRuleSet = INITIAL_MARGIN_RULES,
): Decimal {
  const ct = carat === null ? null : dec(carat);
  const rule = ruleSet.rules.find((r) => {
    if (r.category !== category) return false;
    if (ct === null) return r.caratFrom === null && r.caratTo === null;
    if (r.caratFrom !== null && ct.lt(dec(r.caratFrom))) return false;
    if (r.caratTo !== null && ct.gt(dec(r.caratTo))) return false;
    return true;
  });
  if (!rule) {
    throw new Error(
      `Brak reguły marży dla kategorii „${category}” i masy ${carat ?? "–"} ct (wersja ${ruleSet.version}).`,
    );
  }
  return dec(rule.multiplier);
}

export type GrossProfitRating = "reject" | "standard" | "attractive" | "high_value";

/** Ocena zysku brutto zlecenia wg progów z kalkulator!M9:M12 (FR-23). */
export function rateGrossProfit(
  grossProfit: Num,
  thresholds: { low: Num; standard: Num; high: Num },
): GrossProfitRating {
  const gp = dec(grossProfit);
  if (gp.lt(dec(thresholds.low))) return "reject";
  if (gp.lte(dec(thresholds.standard))) return "standard";
  if (gp.lte(dec(thresholds.high))) return "attractive";
  return "high_value";
}
