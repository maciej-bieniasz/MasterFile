"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import { goldBuybacks } from "@/db/schema";
import type { CalcResult } from "@/components/calc-form";
import {
  APPRAISAL_FACTORS,
  appraise,
  catawikiListingPrice,
  catawikiPayout,
  goldBuyback,
  marginMultiplier,
  quoteBands,
  STONE_CATEGORIES,
  stoneRetailPrice,
  type AppraisalFactor,
} from "@/domain/pricing";
import { dec } from "@/domain/decimal";
import { todayIso } from "@/domain/workflow";
import { formatNum, formatPct, formatPln } from "@/lib/format";
import { activeMarginRuleSet, DEFAULT_CATAWIKI, getSetting, type CatawikiConfig } from "@/server/admin";
import { audit } from "@/server/audit";
import { assertPermission } from "@/server/auth/dal";
import { formObject, optDecimal, optUuid } from "@/server/forms";
import { persistSnapshot } from "@/server/market/service";
import { saveQuote, snapshotForQuote } from "@/server/quotes";
import { seesClients } from "@/server/auth/policy";

const n = optDecimal.transform((v) => v ?? "0");
const STONE = z.enum(STONE_CATEGORIES);

async function run(fd: FormData, kind: string, compute: (ctx: Awaited<ReturnType<typeof context>>) => Promise<{ result: CalcResult; inputs: unknown }>): Promise<CalcResult> {
  try {
    const user = await assertPermission("calculators.use");
    const ctx = await context();
    const { result, inputs } = await compute(ctx);
    if (fd.get("save") === "1" && !result.error) {
      await saveQuote(ctx.db, {
        kind,
        userId: user.id,
        clientId: seesClients(user) ? optUuid.parse(fd.get("clientId")) : null,
        inputs,
        result: result.rows,
        ruleSetId: ctx.rules?.id ?? null,
      });
      return { ...result, saved: true };
    }
    return result;
  } catch (e) {
    if (e instanceof z.ZodError) return { error: e.issues.map((i) => i.message).join(" · ") };
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

async function context() {
  const { db } = await getDb();
  const [{ snapshot, settings, sources }, rules] = await Promise.all([snapshotForQuote(db), activeMarginRuleSet(db)]);
  return { db, snapshot, settings, sources, rules: rules ?? undefined };
}

const paramsNote = (ctx: Awaited<ReturnType<typeof context>>) =>
  `Parametry: USD ${formatNum(ctx.snapshot.usdPln, 4)}, EUR ${formatNum(ctx.snapshot.eurPln, 4)}, złoto czyste ${formatPln(ctx.snapshot.gold999PerGram)}/g (z ${ctx.sources.gold?.date}).`;

/* ------------------------------ Obrączki ------------------------------ */

const bandsSchema = z.object({
  variant: z.enum(["material", "total"]),
  stonesUsd: n,
  stonesCategory: STONE,
  gold585Grams: n,
  gold750Grams: n,
  making: n,
  engraving: n,
  rhodium: n,
  stoneSetting: n,
  matting: n,
});

export async function bandsAction(_: CalcResult, fd: FormData): Promise<CalcResult> {
  return run(fd, "bands", async (ctx) => {
    const i = bandsSchema.parse(formObject(fd));
    const r = quoteBands(i, ctx.snapshot, ctx.settings, ctx.rules);
    return {
      inputs: i,
      result: {
        rows: [
          ["Kamienie (koszt)", formatPln(r.stonesCostPln.toFixed(2))],
          ["Złoto (koszt)", formatPln(r.goldCost.toFixed(2))],
          [`Złoto z ubytkiem ${formatPct(ctx.settings.castingLoss)}`, formatPln(r.goldCostWithLoss.toFixed(2))],
          ["Robocizna", formatPln(r.labour.toFixed(2))],
          ["Koszty netto", formatPln(r.costNet.toFixed(2))],
          ["Cena netto", formatPln(r.priceNet.toFixed(2))],
          ["Cena brutto", formatPln(r.priceGross.toFixed(2)), true],
          ["Zysk netto", formatPln(r.profitNet.toFixed(2))],
          ["Marża (GM%)", formatPct(r.grossMargin?.toString())],
        ],
        notes: [paramsNote(ctx)],
      },
    };
  });
}

/* ------------------------------ Ekspertyza ---------------------------- */

const appraisalSchema = z.object({
  stonesUsd: n,
  gold585Grams: n,
  gold750Grams: n,
  platinum950Grams: n,
  labour: n,
  margin: optDecimal.transform((v) => v ?? "0.3"),
});

export async function appraisalAction(_: CalcResult, fd: FormData): Promise<CalcResult> {
  return run(fd, "appraisal", async (ctx) => {
    const o = formObject(fd);
    const i = appraisalSchema.parse(o);
    const adjustments: Partial<Record<AppraisalFactor, string>> = {};
    for (const k of Object.keys(APPRAISAL_FACTORS) as AppraisalFactor[]) {
      const v = optDecimal.parse(o[`adj_${k}`]);
      if (v && v !== "0") adjustments[k] = dec(v).div(100).toString();
    }
    const r = appraise({ ...i, margin: dec(i.margin).div(100).toString(), adjustments }, ctx.snapshot, ctx.settings);
    return {
      inputs: { ...i, adjustments },
      result: {
        rows: [
          ["Wartość kamieni", formatPln(r.stonesValue.toFixed(2))],
          ["Wartość metalu", formatPln(r.metalValue.toFixed(2))],
          ["Koszt bazowy", formatPln(r.baseValue.toFixed(2))],
          ["Korekty", formatPln(r.adjustmentsValue.toFixed(2))],
          ["Po korektach", formatPln(r.adjustedValue.toFixed(2))],
          ["Marża", formatPln(r.marginValue.toFixed(2))],
          ["Wartość rynkowa", formatPln(r.marketValue.toFixed(2)), true],
          ["Wartość komisowa", formatPln(r.commissionValue.toFixed(2))],
          ["Wartość lombardowa", `${formatPln(r.pawnValueRange[0].toFixed(2))} – ${formatPln(r.pawnValueRange[1].toFixed(2))}`],
          ["Wartość odtworzeniowa", formatPln(r.replacementValue.toFixed(2))],
        ],
        notes: [paramsNote(ctx), "Zapis ekspertyzy z numerem i PDF: moduł Ekspertyzy."],
      },
    };
  });
}

/* --------------------------- Wycena kamienia --------------------------- */

const diamondSchema = z.object({
  priceUsd: n,
  deliveryUsd: n,
  category: STONE,
  carat: optDecimal,
  multiplier: optDecimal,
});

export async function diamondAction(_: CalcResult, fd: FormData): Promise<CalcResult> {
  return run(fd, "diamond", async (ctx) => {
    const i = diamondSchema.parse(formObject(fd));
    const multiplier = i.multiplier ?? marginMultiplier(i.category, i.carat, ctx.rules).toString();
    const r = stoneRetailPrice({ priceUsd: i.priceUsd, deliveryUsd: i.deliveryUsd, multiplier }, ctx.snapshot);
    return {
      inputs: { ...i, multiplier },
      result: {
        rows: [
          ["Mnożnik", `× ${formatNum(multiplier, 2)}${i.multiplier ? " (ręczny)" : ` (${ctx.rules?.version ?? "reguły"})`}`],
          ["Cena netto USD", `${formatNum(r.netUsd.toFixed(2))} USD`],
          ["Cena brutto USD", `${formatNum(r.grossUsd.toFixed(2))} USD`],
          ["Cena netto PLN", formatPln(r.netPln.toFixed(2))],
          ["Cena brutto PLN", formatPln(r.grossPln.toFixed(2)), true],
          ["Zysk netto", formatPln(r.profitPln.toFixed(2))],
        ],
        notes: [paramsNote(ctx)],
      },
    };
  });
}

/* ------------------------------- Catawiki ------------------------------ */

const catawikiSchema = z.object({ mode: z.enum(["payout", "listing"]), amount: n });

export async function catawikiAction(_: CalcResult, fd: FormData): Promise<CalcResult> {
  return run(fd, "catawiki", async (ctx) => {
    const i = catawikiSchema.parse(formObject(fd));
    const cfg = await getSetting<CatawikiConfig>(ctx.db, "catawiki", DEFAULT_CATAWIKI);
    const s = { ...cfg, vatRate: ctx.snapshot.vatRate, eurPln: ctx.snapshot.eurPln };
    const rows: [string, string, boolean?][] = [];
    if (i.mode === "payout") {
      const r = catawikiPayout(i.amount, s);
      rows.push(
        ["Cena sprzedaży", formatPln(i.amount)],
        ["Opłata stała", formatPln(r.fixedFee.toFixed(2))],
        ["Opłaty Catawiki netto", formatPln(r.feeNet.toFixed(2))],
        ["Opłaty Catawiki brutto", formatPln(r.feeGross.toFixed(2))],
        ["Prowizja własna", formatPln(r.ownCommission.toFixed(2))],
        ["Do wypłaty dla sprzedającego", formatPln(r.payout.toFixed(2)), true],
      );
    } else {
      const r = catawikiListingPrice(i.amount, s);
      rows.push(
        ["Docelowa wypłata", formatPln(i.amount)],
        ["Cena wystawienia", formatPln(r.listingPricePln.toFixed(2)), true],
        ["Cena wystawienia EUR", `${formatNum(r.listingPriceEur.toFixed(2))} EUR`],
        ["Kontrola: wypłata przy tej cenie", formatPln(r.check.payout.toFixed(2))],
      );
    }
    return {
      inputs: i,
      result: {
        rows,
        notes: [
          `Prowizja Catawiki ${formatPct(cfg.commissionRate)} + VAT, prowizja własna ${formatPct(cfg.ownCommissionRate)}, EUR ${formatNum(ctx.snapshot.eurPln, 4)}.`,
          "Poprawka B21: prowizja własna bez VAT (arkusz doliczał VAT do własnej prowizji).",
        ],
      },
    };
  });
}

/* ------------------------------ Skup złota ----------------------------- */

const FINENESS = [999, 750, 585, 500, 375, 333] as const;

export async function buybackAction(_: CalcResult, fd: FormData): Promise<CalcResult> {
  return run(fd, "buyback", async (ctx) => {
    const o = formObject(fd);
    const lines = FINENESS.map((f) => ({ fineness: f, grams: optDecimal.parse(o[`g${f}`]) ?? "0" })).filter((l) => l.grams !== "0");
    const ratio = optDecimal.parse(o.ratio) ?? String(ctx.settings.buybackRatio);
    if (!lines.length) return { inputs: {}, result: { error: "Podaj masę złota co najmniej jednej próby." } };
    const r = goldBuyback({ lines, gold999PerGram: ctx.snapshot.gold999PerGram, buyRatio: ratio });
    const rows: [string, string, boolean?][] = [
      ...lines.map((l) => [`Próba ${l.fineness}: ${formatNum(l.grams, 2)} g × ${formatPln(r.pricePerGramByFineness(l.fineness).toFixed(2))}/g`, formatPln(r.pricePerGramByFineness(l.fineness).mul(l.grams).toFixed(2))] as [string, string]),
      ["Czyste złoto", `${formatNum(r.fineGrams.toFixed(3), 3)} g`],
      ["Wartość rynkowa", formatPln(r.marketValue.toFixed(2))],
      [`Cena skupu (${formatPct(ratio)})`, formatPln(r.buyPrice.toFixed(2)), true],
    ];
    if (o.register === "1") {
      const user = await assertPermission("service.write");
      const { id: snapshotId } = await persistSnapshot(ctx.db);
      const [b] = await ctx.db
        .insert(goldBuybacks)
        .values({
          clientId: seesClients(user) ? optUuid.parse(o.clientId) : null,
          buybackDate: todayIso(),
          lines: lines.map((l) => ({ fineness: l.fineness, grams: l.grams })),
          fineGrams: r.fineGrams.toFixed(3),
          pricePerGram: dec(ctx.snapshot.gold999PerGram).toFixed(2),
          buyRatio: ratio,
          totalPaid: r.buyPrice.toFixed(2),
          snapshotId,
        })
        .returning();
      await audit(ctx.db, { userId: user.id, entityType: "buyback", entityId: b.id, action: "create", after: b });
      revalidatePath("/skup");
      return { inputs: lines, result: { rows, notes: [paramsNote(ctx), "Transakcja skupu zapisana w rejestrze."] } };
    }
    return { inputs: lines, result: { rows, notes: [paramsNote(ctx)] } };
  });
}
