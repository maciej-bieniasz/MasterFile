/**
 * Dane startowe: etapy produkcji, słowniki, reguły marży i ustawienia.
 * Idempotentne: można uruchamiać wielokrotnie.
 */
import { inTransaction, type Db } from "./client";
import { dictionaries, marginRuleSets, marginRules, productionStages, settings } from "./schema";
import { DEFAULT_SETTINGS, INITIAL_MARGIN_RULES } from "@/domain/pricing";

/** Kolejność i nazwy jak w liście statusów pipeline (zakładka `pipeline`, kolumna X). */
export const PRODUCTION_STAGES = [
  ["design", "Projektowanie"],
  ["print3d", "Wydruk 3D"],
  ["casting", "Odlew"],
  ["setting", "Oprawa"],
  ["finishing", "Wykończenie"],
  ["engraving", "Grawer"],
  ["rhodium", "Rodowanie"],
  ["hallmark", "Cechowanie"],
  ["shipping", "Do wysłania"],
] as const;

const DICTIONARIES: Record<string, [code: string, label: string, description?: string][]> = {
  purchase_type: [
    ["engagement", "Engagement"],
    ["self_purchase", "Self-Purchase"],
    ["gift_milestone", "Gift Milestone"],
    ["high_value_collector", "High-Value Collector"],
    ["b2b", "B2B"],
    ["wedding_band", "Wedding Band"],
    ["other", "Inne"],
  ],
  priority: [
    ["urgent", "Pilne"],
    ["high", "Wysoki"],
    ["medium", "Średni"],
    ["low", "Niski"],
    ["very_low", "Bardzo niski"],
  ],
  review_status: [
    ["todo", "Do zrobienia"],
    ["request_1", "Prośba I wysłana"],
    ["request_2", "Prośba II wysłana"],
    ["done", "Opinia wystawiona"],
    ["skip", "Nie prosimy o opinię"],
    ["na", "n/d"],
  ],
  service_type: [
    ["resizing", "Zmiana rozmiaru"],
    ["repair", "Naprawa"],
    ["appraisal", "Ekspertyza"],
    ["court_expertise", "Ekspertyza sądowa"],
    ["stone_replacement", "Wymiana kamienia"],
    ["commission", "Komis"],
    ["refreshing", "Odświeżenie"],
    ["purchase", "Skup złota / diamentów"],
    ["other", "Inne"],
  ],
  collection: [
    ["eternal", "Eternal"],
    ["everlove", "Everlove"],
    ["everlight", "Everlight"],
    ["opus", "Opus"],
    ["city", "City"],
    ["line", "Line"],
    ["audrey", "Audrey"],
    ["man", "Man"],
  ],
  price_tier: [
    ["prestige", "Prestige"],
    ["hero", "Hero"],
    ["core", "Core"],
    ["entry", "Entry"],
    ["workshop", "Pracownia"],
  ],
  // Znaczenie kodów do potwierdzenia przez właściciela (pytanie Q1 w docs/wymagania.md).
  settlement_code: [
    ["F", "F", "do potwierdzenia"],
    ["G", "G", "do potwierdzenia"],
    ["S", "S", "do potwierdzenia"],
    ["U", "U", "do potwierdzenia"],
    ["A", "A", "do potwierdzenia"],
  ],
  gold_color: [
    ["yellow", "Żółte"],
    ["white", "Białe"],
    ["rose", "Różowe"],
    ["mix", "Mix"],
    ["platinum", "Platyna"],
  ],
  cost_category: [
    ["salaries", "Wynagrodzenia"],
    ["rent", "Czynsz i media"],
    ["ads_google", "Reklama Google"],
    ["ads_meta", "Reklama Meta"],
    ["ads_other", "Reklama – inne"],
    ["accounting", "Księgowość"],
    ["software", "Oprogramowanie i subskrypcje"],
    ["telecom", "Telefon i internet"],
    ["insurance", "Ubezpieczenia"],
    ["shipping", "Wysyłki i transport"],
    ["equipment", "Sprzęt i narzędzia"],
    ["other", "Inne"],
  ],
  lead_channel: [
    ["phone", "Telefon"],
    ["instagram", "Instagram"],
    ["facebook", "Facebook"],
    ["whatsapp", "WhatsApp"],
    ["email", "E-mail"],
    ["website", "Formularz WWW"],
    ["referral", "Polecenie"],
    ["showroom", "Wizyta w pracowni"],
    ["other", "Inne"],
  ],
  product_type: [
    ["ring", "Pierścionek"],
    ["wedding_band", "Obrączka"],
    ["earrings", "Kolczyki"],
    ["pendant", "Naszyjnik / wisiorek"],
    ["bracelet", "Bransoletka"],
    ["other", "Inne"],
  ],
};

export async function seed(db: Db) {
  await db
    .insert(productionStages)
    .values(PRODUCTION_STAGES.map(([code, label], i) => ({ code, label, seq: (i + 1) * 10 })))
    .onConflictDoNothing();

  for (const [kind, entries] of Object.entries(DICTIONARIES)) {
    await db
      .insert(dictionaries)
      .values(entries.map(([code, label, description], i) => ({ kind, code, label, description, sortOrder: i })))
      .onConflictDoNothing();
  }

  // Zestaw reguł i jego reguły razem: przerwa w połowie nie może zostawić pustego zestawu
  // (onConflictDoNothing przy następnym starcie już by go nie uzupełnił).
  await inTransaction(db, async (db) => {
    const inserted = await db
      .insert(marginRuleSets)
      .values({
        version: INITIAL_MARGIN_RULES.version,
        validFrom: INITIAL_MARGIN_RULES.validFrom,
        note: "Z formuły IFS kalkulator!H30. Do zatwierdzenia przez admina (Q2).",
      })
      .onConflictDoNothing()
      .returning({ id: marginRuleSets.id });
    if (inserted.length) {
      await db.insert(marginRules).values(
        INITIAL_MARGIN_RULES.rules.map((r) => ({
          ruleSetId: inserted[0].id,
          category: r.category,
          caratFrom: r.caratFrom === null ? null : String(r.caratFrom),
          caratTo: r.caratTo === null ? null : String(r.caratTo),
          multiplier: String(r.multiplier),
        })),
      );
    }
  });

  await db
    .insert(settings)
    .values([
      { key: "vatRate", value: "0.23" },
      { key: "business", value: DEFAULT_SETTINGS },
    ])
    .onConflictDoNothing();
}
