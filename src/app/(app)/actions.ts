"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import { quoteRing, rateGrossProfit, STONE_CATEGORIES, type RingQuoteVariant } from "@/domain/pricing";
import { MissingRateError, syncNbpRates } from "@/server/market/service";
import { activeMarginRuleSet } from "@/server/admin";
import { saveQuote, snapshotForQuote } from "@/server/quotes";
import { assertPermission } from "@/server/auth/dal";
import { seesClients } from "@/server/auth/policy";

export async function syncNbpAction() {
  await assertPermission("rates.read");
  const { db } = await getDb();
  await syncNbpRates(db);
  revalidatePath("/");
}

const num = z
  .string()
  .trim()
  .transform((s) => s.replace(/\s/g, "").replace(",", "."))
  .pipe(z.string().regex(/^-?\d*(\.\d+)?$/, "Niepoprawna liczba"))
  .transform((s) => (s === "" ? "0" : s));

const stoneSchema = z.object({
  category: z.enum(STONE_CATEGORIES),
  carat: num,
  priceUsd: num,
});

const ringSchema = z.object({
  variant: z.enum(["I", "II", "workshop"]),
  center: stoneSchema,
  side: stoneSchema,
  gold585Grams: num,
  gold750Grams: num,
  design: num,
  casting: num,
  setting: num,
  rhodium: num,
});

export interface RingQuoteState {
  error?: string;
  result?: {
    variant: RingQuoteVariant;
    lines: { label: string; cost: string; price: string }[];
    costNet: string;
    priceNet: string;
    priceGross: string;
    profitNet: string;
    grossMargin: string | null;
    rating: string;
    params: { usdPln: string; gold999PerGram: string; date: string; rules: string };
    quoteId?: string;
  };
}

const MELEE_OR_GEM = new Set(["melee_natural", "melee_lab", "gemstone", "gemstone_big_three"]);

export async function quoteRingAction(_prev: RingQuoteState, form: FormData): Promise<RingQuoteState> {
  await assertPermission("calculators.use");
  const parsed = ringSchema.safeParse({
    variant: form.get("variant"),
    center: {
      category: form.get("centerCategory"),
      carat: form.get("centerCarat") ?? "",
      priceUsd: form.get("centerPriceUsd") ?? "",
    },
    side: {
      category: form.get("sideCategory"),
      carat: form.get("sideCarat") ?? "",
      priceUsd: form.get("sidePriceUsd") ?? "",
    },
    gold585Grams: form.get("gold585Grams") ?? "",
    gold750Grams: form.get("gold750Grams") ?? "",
    design: form.get("design") ?? "",
    casting: form.get("casting") ?? "",
    setting: form.get("setting") ?? "",
    rhodium: form.get("rhodium") ?? "",
  });
  if (!parsed.success) {
    return { error: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
  }
  const v = parsed.data;
  try {
    const { db } = await getDb();
    const { snapshot, settings, sources } = await snapshotForQuote(db);
    const rules = await activeMarginRuleSet(db);
    const stone = (s: typeof v.center) =>
      Number(s.priceUsd) === 0
        ? null
        : {
            category: s.category,
            carat: MELEE_OR_GEM.has(s.category) ? null : s.carat,
            priceUsd: s.priceUsd,
          };
    const r = quoteRing(
      {
        variant: v.variant,
        centerStone: stone(v.center),
        sideStones: stone(v.side),
        gold585Grams: v.gold585Grams,
        gold750Grams: v.gold750Grams,
        design: v.design,
        casting: v.casting,
        setting: v.setting,
        rhodium: v.rhodium,
      },
      snapshot,
      settings,
      rules ?? undefined,
    );
    const result = {
        variant: r.variant,
        lines: r.lines.map((l) => ({ label: l.label, cost: l.cost.toFixed(2), price: l.price.toFixed(2) })),
        costNet: r.costNet.toFixed(2),
        priceNet: r.priceNet.toFixed(2),
        priceGross: r.priceGross.toFixed(2),
        profitNet: r.profitNet.toFixed(2),
        grossMargin: r.grossMargin?.toFixed(4) ?? null,
        rating: rateGrossProfit(r.profitNet, settings.grossProfitThresholds),
        params: {
          usdPln: String(snapshot.usdPln),
          gold999PerGram: String(snapshot.gold999PerGram),
          date: sources.gold!.date,
          rules: rules?.version ?? "wbudowane",
        },
    };
    if (form.get("save") === "1") {
      const user = await assertPermission("calculators.use");
      const quoteId = await saveQuote(db, { kind: "ring", userId: user.id, clientId: seesClients(user) ? form.get("clientId")?.toString() || null : null, inputs: v, result, ruleSetId: rules?.id ?? null });
      return { result: { ...result, quoteId } };
    }
    return { result };
  } catch (e) {
    if (e instanceof MissingRateError || e instanceof Error) return { error: e.message };
    throw e;
  }
}
