"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import type { ActionResult } from "@/components/action-form";
import { STONE_CATEGORIES } from "@/domain/pricing";
import { todayIso } from "@/domain/workflow";
import { addStageDef, createRuleSet, createUser, saveSettings, setStaffPermissions, setSetting, updateStageDef, updateUser, upsertDictionaryEntry } from "@/server/admin";
import { assertPermission } from "@/server/auth/dal";
import { checkbox, formObject, optDate, optDecimal, optText, optUuid, parseForm, reqDecimal, reqText, runAction } from "@/server/forms";
import { RATE_KINDS, setManualRate, syncNbpRates, type MarketRateKind } from "@/server/market/service";
import { audit } from "@/server/audit";

/* ---------------------------- Kursy i metale ---------------------------- */

const rateSchema = z.object({
  kind: z.enum(Object.keys(RATE_KINDS) as [MarketRateKind, ...MarketRateKind[]]),
  date: optDate,
  value: reqDecimal("Wartość"),
  note: optText,
});

export async function manualRateAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("rates.write");
    const p = parseForm(rateSchema, fd);
    if ("error" in p) return p;
    if (Number(p.data.value) <= 0) return { error: "Wartość musi być dodatnia." };
    const { db } = await getDb();
    const date = p.data.date ?? todayIso();
    await setManualRate(db, { kind: p.data.kind, date, value: p.data.value, note: p.data.note ?? undefined, userId: user.id });
    await audit(db, { userId: user.id, entityType: "market_rate", entityId: `${p.data.kind}:${date}`, action: "update", diff: { value: p.data.value, note: p.data.note } });
    revalidatePath("/ustawienia/parametry");
    revalidatePath("/");
    return { ok: `Zapisano ${RATE_KINDS[p.data.kind]} = ${p.data.value} na ${date}. Wpis ręczny ma pierwszeństwo przed NBP z tego dnia.` };
  });
}

export async function syncNbpFormAction(_: ActionResult): Promise<ActionResult> {
  return runAction(async () => {
    await assertPermission("rates.read");
    const { db } = await getDb();
    const r = await syncNbpRates(db);
    revalidatePath("/ustawienia/parametry");
    revalidatePath("/");
    return { ok: r.length ? `Pobrano: ${r.map((x) => `${RATE_KINDS[x.kind as MarketRateKind] ?? x.kind} ${x.value}`).join(", ")}` : "NBP nie zwrócił nowych notowań." };
  });
}

/* ------------------------------ Reguły marży ---------------------------- */

export async function createRuleSetAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("margins.write");
    const o = formObject(fd);
    const version = String(o.version ?? "").trim();
    const validFrom = optDate.parse(o.validFrom) ?? todayIso();
    if (!version) return { error: "Podaj nazwę wersji." };
    const cats = (o.category as string[] | undefined) ?? [];
    const from = (o.caratFrom as string[] | undefined) ?? [];
    const to = (o.caratTo as string[] | undefined) ?? [];
    const mult = (o.multiplier as string[] | undefined) ?? [];
    const rules = [];
    for (let i = 0; i < cats.length; i++) {
      const m = optDecimal.safeParse(mult[i]);
      if (!cats[i] || !m.success || m.data === null) continue;
      if (!(STONE_CATEGORIES as readonly string[]).includes(cats[i])) return { error: `Nieznana kategoria: ${cats[i]}` };
      const f = optDecimal.safeParse(from[i]);
      const t = optDecimal.safeParse(to[i]);
      if (!f.success || !t.success) return { error: `Wiersz ${i + 1}: niepoprawna masa.` };
      rules.push({ category: cats[i] as (typeof STONE_CATEGORIES)[number], caratFrom: f.data, caratTo: t.data, multiplier: m.data });
    }
    const { db } = await getDb();
    await createRuleSet(db, user.id, { version, validFrom, note: optText.parse(o.note), rules });
    revalidatePath("/ustawienia/marze");
    return { ok: `Zapisano wersję „${version}” (${rules.length} reguł), obowiązuje od ${validFrom}.` };
  });
}

/* ------------------------------ Ustawienia ------------------------------ */

const settingsSchema = z.object({
  vatRate: reqDecimal("VAT"),
  caratToGram: reqDecimal("Przelicznik ct→g"),
  defaultDeadlineDays: reqDecimal("Termin domyślny").transform(Number),
  ringIMarkup: reqDecimal("Mnożnik złota wariant I"),
  ringIIGoldMarkup: reqDecimal("Mnożnik złota wariant II"),
  workshopGoldMarkup: reqDecimal("Mnożnik złota pracownia"),
  workshopFixedMargin: reqDecimal("Marża kwotowa"),
  buybackRatio: reqDecimal("Współczynnik skupu"),
  commissionValueRatio: reqDecimal("Wartość komisowa"),
  gpLow: reqDecimal("Próg GP niski"),
  gpStandard: reqDecimal("Próg GP standard"),
  gpHigh: reqDecimal("Próg GP wysoki"),
  bandsGoldMarkup: reqDecimal("Obrączki: narzut na złoto"),
  bandsFixedMargin: reqDecimal("Obrączki: marża kwotowa"),
  bandsTotalMarkup: reqDecimal("Obrączki: mnożnik całości"),
  castingLoss: reqDecimal("Ubytek odlewu"),
});

export async function saveSettingsAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("settings.write");
    const p = parseForm(settingsSchema, fd);
    if ("error" in p) return p;
    const { vatRate, gpLow, gpStandard, gpHigh, ...rest } = p.data;
    const { db } = await getDb();
    await saveSettings(db, user.id, { ...rest, grossProfitThresholds: { low: gpLow, standard: gpStandard, high: gpHigh } }, vatRate);
    revalidatePath("/ustawienia/ogolne");
    return { ok: "Zapisano. Nowe wartości dotyczą kolejnych wycen; zapisane wyceny zachowują swoje parametry." };
  });
}

export async function saveCatawikiAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("settings.write");
    const o = formObject(fd);
    const from = (o.fromEur as string[] | undefined) ?? [];
    const fee = (o.feeEur as string[] | undefined) ?? [];
    const fixedFeeTiers = [];
    for (let i = 0; i < fee.length; i++) {
      const f = optDecimal.parse(from[i]);
      const v = optDecimal.parse(fee[i]);
      if (f === null || v === null) continue;
      fixedFeeTiers.push({ fromEur: f, feeEur: v });
    }
    const commissionRate = optDecimal.parse(o.commissionRate);
    const ownCommissionRate = optDecimal.parse(o.ownCommissionRate);
    if (!commissionRate || !ownCommissionRate) return { error: "Podaj obie prowizje." };
    const { db } = await getDb();
    await setSetting(db, user.id, "catawiki", { commissionRate, ownCommissionRate, fixedFeeTiers });
    revalidatePath("/ustawienia/ogolne");
    return { ok: "Zapisano ustawienia Catawiki." };
  });
}

/* ------------------------------ Użytkownicy ----------------------------- */

const userSchema = z.object({
  email: z.email("Niepoprawny e-mail").optional(),
  name: optText,
  role: z.enum(["admin", "staff", "contractor"]),
  contractorId: optUuid,
  active: checkbox,
  /** Checkboxy uprawnień; formularz zawsze wysyła pustą wartość, więc brak zaznaczeń = pusta lista. */
  permissions: z.array(z.string()).optional(),
});

export async function saveUserAction(id: string | null, _: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await assertPermission("users.manage");
    const p = parseForm(userSchema, fd);
    if ("error" in p) return p;
    const { db } = await getDb();
    if (id) {
      await updateUser(db, actor.id, id, p.data);
      revalidatePath("/ustawienia/uzytkownicy");
      return { ok: "Zapisano." };
    }
    if (!p.data.email) return { error: "Podaj e-mail." };
    const u = await createUser(db, actor.id, { email: p.data.email, name: p.data.name, role: p.data.role, contractorId: p.data.contractorId, permissions: p.data.permissions });
    revalidatePath("/ustawienia/uzytkownicy");
    return { ok: `Utworzono konto ${u.email}. Użytkownik loguje się linkiem e-mail${u.role !== "contractor" ? " albo kontem Google" : ""}.` };
  });
}

/* ------------------------- Dostępy pracowników -------------------------- */

const accessSchema = z.object({ users: z.array(z.uuid()).min(1).max(500) });

/** Macierz dostępów: dla każdego pracownika z formularza (users[]) zaznaczone uprawnienia z pól `perm:<id>`. */
export async function saveAccessAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await assertPermission("users.manage");
    const p = accessSchema.safeParse({ users: fd.getAll("users[]") });
    if (!p.success) return { error: "Nieprawidłowa lista pracowników." };
    const changes = [...new Set(p.data.users)].map((userId) => ({
      userId,
      permissions: fd.getAll(`perm:${userId}`).filter((v): v is string => typeof v === "string"),
    }));
    const { db } = await getDb();
    const n = await setStaffPermissions(db, actor.id, changes);
    revalidatePath("/ustawienia/dostepy");
    revalidatePath("/ustawienia/uzytkownicy");
    return { ok: n ? `Zapisano dostępy (zmienione konta: ${n}). Zmiana działa od razu.` : "Bez zmian." };
  });
}

/* ------------------------------- Słowniki ------------------------------- */

const dictSchema = z.object({
  id: optUuid,
  code: optText,
  label: reqText("Etykieta"),
  sortOrder: optDecimal.transform((v) => (v ? Number(v) : 0)),
  active: checkbox,
});

export async function saveDictionaryAction(kind: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("dictionaries.write");
    const p = parseForm(dictSchema, fd);
    if ("error" in p) return p;
    const code = p.data.code ?? p.data.label.toLowerCase().normalize("NFD").replace(/[^\w]+/g, "_").replace(/^_|_$/g, "");
    const { db } = await getDb();
    await upsertDictionaryEntry(db, user.id, kind, { ...p.data, code });
    revalidatePath("/ustawienia/slowniki");
    return { ok: "Zapisano." };
  });
}

const stageDefSchema = z.object({
  code: optText,
  label: reqText("Nazwa etapu"),
  seq: reqDecimal("Kolejność").transform(Number),
  active: checkbox,
});

export async function saveStageDefAction(code: string | null, _: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("dictionaries.write");
    const p = parseForm(stageDefSchema, fd);
    if ("error" in p) return p;
    const { db } = await getDb();
    if (code) await updateStageDef(db, user.id, code, p.data);
    else {
      const newCode = p.data.code ?? p.data.label.toLowerCase().normalize("NFD").replace(/[^\w]+/g, "_");
      await addStageDef(db, user.id, { code: newCode, label: p.data.label, seq: p.data.seq });
    }
    revalidatePath("/ustawienia/slowniki");
    return { ok: "Zapisano." };
  });
}
