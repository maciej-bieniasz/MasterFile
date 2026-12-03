/**
 * Testy odtworzone z wartości w eksporcie arkusza „Diamond Appraiser Master File”
 * (stan 2026-12-02). Komentarz przy każdym przypadku wskazuje komórki źródłowe.
 * Przypadki, w których aplikacja świadomie odbiega od arkusza (naprawione błędy),
 * są oznaczone identyfikatorem błędu z docs/analiza-excela.md.
 */
import { describe, expect, it } from "vitest";
import { dec } from "../decimal";
import {
  DEFAULT_CATAWIKI_TIERS,
  DEFAULT_SETTINGS,
  alloyFromCode,
  appraisalRegisterValue,
  appraise,
  catawikiListingPrice,
  catawikiPayout,
  goldBuyback,
  marginMultiplier,
  metalPricePerGram,
  netFromGross,
  orderCost,
  orderWeights,
  quoteRing,
  rateGrossProfit,
  stonePurchaseCostPln,
  stoneRetailPrice,
  type CalcSnapshot,
} from ".";

/** Parametry z kalkulatora: T12 = 5900 zł/10 g 999 → 590 zł/g; H28 = 4.1; VAT 23%. */
const sheet: CalcSnapshot = {
  usdPln: "4.1",
  eurPln: "4.25",
  gold999PerGram: 590,
  platinum999PerGram: 330,
  vatRate: "0.23",
};

const fx = (v: { toFixed: (n: number) => string }, places = 2) => v.toFixed(places);

describe("ceny metali (kalkulator S13:U16)", () => {
  it.each([
    [750, "442.50"], // U13 = T12/T13
    [585, "345.15"], // U14 (w arkuszu wpisane na sztywno, B5)
    [375, "221.25"], // U15
    [333, "196.47"], // U16
  ])("złoto %i → %s zł/g", (code, expected) => {
    expect(fx(metalPricePerGram(alloyFromCode(code), sheet))).toBe(expected);
  });

  it("platyna 950 ma własną cenę (B6: w arkuszu koszt = 0)", () => {
    expect(fx(metalPricePerGram(alloyFromCode(950), sheet))).toBe("313.50");
  });

  it("brak ceny platyny zatrzymuje wycenę zamiast liczyć 0", () => {
    expect(() =>
      metalPricePerGram(alloyFromCode(950), { ...sheet, platinum999PerGram: undefined }),
    ).toThrow(/platyny/);
  });
});

describe("zlecenie pracowni (pipeline)", () => {
  it("wiersz 2: masy, ubytek, koszt złota, GP, GM%", () => {
    // N2=0.6, P2=0.214, AI2=4.35, AK2=4, L2=585, AB2=350, AE2 = 4064/1.23
    const w = orderWeights(
      { castingGrams: "4.35", finishedGrams: 4, mainStoneCarat: "0.6", sideStonesCarat: "0.214" },
      DEFAULT_SETTINGS,
    );
    expect(fx(w.stonesGrams, 4)).toBe("0.1628"); // AJ2
    expect(fx(w.metalNetGrams!, 4)).toBe("3.8372"); // AL2
    expect(fx(w.materialLoss!, 10)).toBe("0.1178850575"); // AM2

    const r = orderCost(
      {
        alloy: alloyFromCode(585),
        castingGrams: "4.35",
        clientSuppliedMetal: false,
        costLines: [{ type: "design", amountNet: 350 }],
        revenueNet: netFromGross(4064, "0.23"),
      },
      sheet,
    );
    expect(fx(r.metalCost, 4)).toBe("1501.4025"); // AA2
    expect(fx(r.totalCostNet, 4)).toBe("1851.4025"); // AD2
    expect(fx(r.grossProfit!, 6)).toBe("1452.662541"); // AF2
    expect(fx(r.grossMargin!, 10)).toBe("0.4396591843"); // AU2
  });

  it("wiersz 3: kamień z zakupu + melee + złoto", () => {
    // Y3=527.2125 (z sprzedaż 2026), Z3 = 6.37*3.7, AI3=2.7575, AE3 = 7500/1.23
    const r = orderCost(
      {
        alloy: alloyFromCode(585),
        castingGrams: "2.7575",
        clientSuppliedMetal: false,
        costLines: [
          { type: "main_stone", amountNet: "527.2125" },
          { type: "side_stones", amountNet: stonePurchaseCostPln({ price: "6.37", fxRate: "3.7" }) },
        ],
        revenueNet: netFromGross(7500, "0.23"),
      },
      sheet,
    );
    expect(fx(r.metalCost, 6)).toBe("951.751125"); // AA3
    expect(fx(r.totalCostNet, 6)).toBe("1502.532625"); // AD3
    expect(fx(r.grossProfit!, 6)).toBe("4595.028351"); // AF3
  });

  it("złoto klienta → koszt metalu 0", () => {
    const r = orderCost(
      { alloy: alloyFromCode(750), castingGrams: 5, clientSuppliedMetal: true, costLines: [], revenueNet: null },
      sheet,
    );
    expect(r.metalCost.isZero()).toBe(true);
    expect(r.grossMargin).toBeNull();
  });

  it("brak masy wyrobu → brak ubytku zamiast #REF! (B7)", () => {
    const w = orderWeights(
      { castingGrams: 3, finishedGrams: null, mainStoneCarat: 1, sideStonesCarat: null },
      DEFAULT_SETTINGS,
    );
    expect(w.materialLoss).toBeNull();
  });
});

describe("reguły marży (IFS kalkulator!H30)", () => {
  it.each([
    ["natural", "0.29", "2.7"],
    ["natural", "0.3", "1.7"],
    ["natural", "0.69", "1.7"],
    ["natural", "0.695", "1.7"], // arkusz: luka 0.69–0.7 → IFS #N/A
    ["natural", "1.2", "1.6"],
    ["natural", "2", "1.2"],
    ["lab", "0.45", "5.5"],
    ["lab", "1.5", "4"],
    ["fancy_lab", "0.3", "5.5"],
    ["melee_natural", null, "3"],
    ["melee_lab", null, "4"],
    ["gemstone_big_three", null, "2"],
  ] as const)("%s %s ct → ×%s", (cat, ct, expected) => {
    expect(marginMultiplier(cat, ct).toString()).toBe(expected);
  });

  it("progi oceny GP (kalkulator M9:M12)", () => {
    const t = DEFAULT_SETTINGS.grossProfitThresholds;
    expect(rateGrossProfit(2999, t)).toBe("reject");
    expect(rateGrossProfit(3000, t)).toBe("standard");
    expect(rateGrossProfit(7001, t)).toBe("attractive");
    expect(rateGrossProfit(20001, t)).toBe("high_value");
  });
});

describe("wycena pierścionka (kalkulator G:Q)", () => {
  const labour = { design: 500, casting: 100, setting: 700, rhodium: 0 };

  it("wariant I, stan arkusza: koszty 1300 → 3198 brutto, zysk 1300 (H16, H17, H18)", () => {
    const r = quoteRing({ variant: "I", ...labour }, sheet, DEFAULT_SETTINGS);
    expect(fx(r.costNet)).toBe("1300.00");
    expect(fx(r.priceGross)).toBe("3198.00");
    expect(fx(r.profitNet)).toBe("1300.00");
  });

  it("wariant II, stan arkusza: 1845 brutto, koszty 1300, zysk 200 (K20, K21, K22)", () => {
    const r = quoteRing({ variant: "II", ...labour }, sheet, DEFAULT_SETTINGS);
    expect(fx(r.priceGross)).toBe("1845.00");
    expect(fx(r.costNet)).toBe("1300.00");
    expect(fx(r.profitNet)).toBe("200.00");
  });

  it("wariant II z kamieniami i złotem = formuły K5, K9, K12, K20, K21, K22", () => {
    // H20=1000 USD (0.5 ct nat → ×1.7), H21=150 USD (melee nat → ×3), H22=4 g 585
    const r = quoteRing(
      {
        variant: "II",
        centerStone: { category: "natural", carat: "0.5", priceUsd: 1000 },
        sideStones: { category: "melee_natural", carat: null, priceUsd: 150 },
        gold585Grams: 4,
        ...labour,
      },
      sheet,
      DEFAULT_SETTINGS,
    );
    // Wyrocznia: formuły arkusza przepisane wprost
    const K5 = 1000 * 4.1 * 1.7;
    const K9 = 150 * 4.1 * 3;
    const K12 = 4 * 345.15 * 2;
    const K20 = (K5 + K9 + K12 + 500 + 100 + 700 + 0 + 200) * 1.23;
    const K21 = 1000 * 4.1 + 150 * 4.1 + 4 * 345.15 + 500 + 100 + 700 + 0;
    expect(fx(r.priceGross, 3)).toBe(K20.toFixed(3));
    expect(fx(r.costNet, 3)).toBe(K21.toFixed(3));
    expect(fx(r.profitNet, 3)).toBe((K20 / 1.23 - K21).toFixed(3));
  });

  it("wariant pracownia: koszt złota liczony (B1) i narzut ×1,5 (B2)", () => {
    const r = quoteRing(
      { variant: "workshop", gold585Grams: 4, gold750Grams: 2, ...labour },
      sheet,
      DEFAULT_SETTINGS,
    );
    const goldCost = 4 * 345.15 + 2 * 442.5;
    expect(fx(r.costNet, 2)).toBe((goldCost + 1300).toFixed(2));
    expect(fx(r.priceNet, 2)).toBe((goldCost * 1.5 + 1300 + 200).toFixed(2));
  });
});

describe("ekspertyza", () => {
  it("kalkulator A:E: koszt bazowy 6080,40 → rynkowa 9090,198 → komisowa 6363,1386", () => {
    // D5=150 USD × D3=4; D7=8 g 585 przy D12=530 zł/g 999; D18=3000; C21=10%, C23=5%; C29=30%
    const r = appraise(
      {
        stonesUsd: 150,
        gold585Grams: 8,
        labour: 3000,
        adjustments: { handmade: "0.1", intricate: "0.05" },
        margin: "0.3",
      },
      { ...sheet, usdPln: 4, gold999PerGram: 530 },
      DEFAULT_SETTINGS,
    );
    expect(fx(r.baseValue)).toBe("6080.40"); // D19
    expect(fx(r.adjustedValue)).toBe("6992.46"); // D28
    expect(fx(r.marketValue, 3)).toBe("9090.198"); // D30
    expect(fx(r.commissionValue, 4)).toBe("6363.1386"); // D31
  });

  it("platyna wliczona do kosztu bazowego (w arkuszu D17 pomijana w D19)", () => {
    const r = appraise(
      { stonesUsd: 0, platinum950Grams: 10, labour: 0, margin: 0 },
      sheet,
      DEFAULT_SETTINGS,
    );
    expect(fx(r.baseValue)).toBe("3135.00");
  });

  it("rejestr ekspertyz, wiersz 2 (K2, R2, S2, V2)", () => {
    const r = appraisalRegisterValue({
      carat: "0.4",
      usdPerCarat: 1600,
      usdPln: "3.96",
      goldGrams: "9.04",
      fineness: "0.75",
      goldUsdPerOunce: "2914.14",
      labour: 1000,
      margin: "0.4",
    });
    expect(fx(r.stones, 1)).toBe("2534.4");
    expect(fx(r.goldPerGramPln, 6)).toBe("278.264369");
    expect(fx(r.gold, 6)).toBe("2515.509895");
    expect(fx(r.total, 6)).toBe("8469.873854");
  });
});

describe("handel kamieniami", () => {
  it("zakup: koszt PLN = (cena + wysyłka) × kurs (sprzedaż 2026 C3 = D3 × B1)", () => {
    expect(fx(stonePurchaseCostPln({ price: "142.98", fxRate: "4.25" }), 3)).toBe("607.665");
    expect(fx(stonePurchaseCostPln({ price: "78.9", shippingFee: "14.99", fxRate: "4.25" }), 4)).toBe(
      "399.0325",
    );
  });

  it("wycena diamentu wiersz 2: D2, I2; J2 z dostawą (B13)", () => {
    const r = stoneRetailPrice(
      { priceUsd: 2000, multiplier: "1.6", deliveryUsd: "17.5" },
      { ...sheet, usdPln: "3.7" },
    );
    expect(fx(r.netUsd, 1)).toBe("3217.5");
    expect(fx(r.netPln)).toBe("11904.75");
    expect(fx(r.grossPln, 4)).toBe("14642.8425"); // arkusz: 14563.2 (bez dostawy, błąd B13)
  });
});

describe("skup złota", () => {
  it("4,54 g próby 999 przy 487,08 zł/g (I2) i cena skupu 750 (E9)", () => {
    const r = goldBuyback({
      lines: [{ fineness: 999, grams: "4.54" }],
      gold999PerGram: "487.08",
      buyRatio: "0.9",
    });
    // Arkusz traktuje 999 jako czyste (F2 = E2×999/999); tu zawartość = 4,54 × 0,999.
    expect(fx(r.fineGrams, 5)).toBe("4.53546");
    expect(fx(r.pricePerGramByFineness(750), 3)).toBe("328.779");
  });
});

describe("Catawiki", () => {
  const s = {
    fixedFeeTiers: DEFAULT_CATAWIKI_TIERS,
    commissionRate: "0.125",
    vatRate: "0.23",
    eurPln: "4.25",
  };

  it("wypłata dla sprzedawcy z 2000 EUR, prowizja własna 5% (B21 arkusza)", () => {
    const r = catawikiPayout(8500, { ...s, ownCommissionRate: "0.05" });
    expect(fx(r.fixedFee, 1)).toBe("42.5"); // B12
    expect(fx(r.feeGross)).toBe("1359.15"); // B16
    expect(fx(r.payout)).toBe("6715.85"); // B21
  });

  it("cena wystawienia daje dokładnie docelową wypłatę (arkusz: 154 772 zamiast 150 000)", () => {
    const r = catawikiListingPrice(150000, { ...s, ownCommissionRate: "0.1" });
    expect(fx(r.check.payout)).toBe("150000.00");
    expect(fx(r.listingPricePln)).toBe("201075.08");
  });
});

describe("obrączki (zakładka obrączki)", () => {
  // Wartości z arkusza: kurs 4,1; złoto 585 = 345,15 zł/g → cena 999 = 345,15 / 0,585.
  const snap = { usdPln: "4.1", eurPln: "4.3", gold999PerGram: dec("345.15").div("0.585").toString(), vatRate: "0.23" };
  const base = {
    stonesUsd: 35,
    stonesCategory: "gemstone_big_three" as const,
    gold585Grams: 9,
    gold750Grams: 0,
    making: 260,
    engraving: 60,
    rhodium: 0,
    stoneSetting: 0,
    matting: 200,
  };
  it("marża w materiale: C22 = 7 461,83 zł brutto, zysk C24 = 1 986,04 zł", async () => {
    const { quoteBands } = await import("./index");
    const r = quoteBands({ ...base, variant: "material" }, snap, DEFAULT_SETTINGS);
    expect(r.priceGross.toFixed(2)).toBe("7461.83");
    expect(r.costNet.toFixed(3)).toBe("4080.485");
    expect(r.profitNet.toFixed(2)).toBe("1986.04");
  });
  it("marża ×1,5: F18 = 7 528,49 zł brutto; koszt bez podwójnego graweru", async () => {
    const { quoteBands } = await import("./index");
    const r = quoteBands({ ...base, variant: "total" }, snap, DEFAULT_SETTINGS);
    expect(r.priceGross.toFixed(2)).toBe("7528.49");
    // arkusz F19 = 4140,485 (grawer 60 zł policzony dwa razy) → poprawnie 4080,485
    expect(r.costNet.toFixed(3)).toBe("4080.485");
  });
});

describe("biżuteria na sprzedaż (SKU)", () => {
  it("koszt z ceny złota, sugerowana cena = koszt brutto × marża, zysk netto z ceny brutto", async () => {
    const { productCost } = await import("./index");
    const snap = { usdPln: "4", eurPln: "4.3", gold999PerGram: "500", vatRate: "0.23" };
    const r = productCost({ gold585Grams: "3", gold750Grams: null, otherCosts: ["1628", "500", "300"], targetMultiplier: "2", salePriceGross: "9840" }, snap);
    // złoto: 3 × 500 × 0,585 = 877,50; koszt netto = 877,50 + 2 428 = 3 305,50
    expect(r.goldCost.toFixed(2)).toBe("877.50");
    expect(r.costNet.toFixed(2)).toBe("3305.50");
    expect(r.suggestedPriceGross!.toFixed(2)).toBe("8131.53");
    expect(r.profitNet!.toFixed(2)).toBe("4694.50");
  });
});
