import "server-only";
import { z } from "zod";
import { dec } from "@/domain/decimal";
import type { ActionResult } from "@/components/action-form";
import { ForbiddenError } from "./auth/dal";

/**
 * Pola nieobowiązkowe mają `.optional()`: w Zod 4 brak klucza (niezaznaczony checkbox, pole niewyświetlane
 * danej roli) inaczej kończy się błędem „expected nonoptional”, mimo że unia dopuszcza undefined.
 * Uwaga przy edycji: brak pola daje null/false – akcja aktualizująca rekord powinna zapisywać tylko
 * pola wysłane przez formularz (zob. onlySubmitted w zlecenia/actions.ts), inaczej wyczyści pola ukryte.
 */

/** Pusty tekst → null. */
export const optText = z
  .union([z.string(), z.null(), z.undefined()])
  .optional()
  .transform((v) => (typeof v === "string" && v.trim() !== "" ? v.trim() : null));

export const reqText = (label: string) =>
  z.string({ error: `${label}: pole wymagane` }).trim().min(1, `${label}: pole wymagane`);

/** Liczba w zapisie polskim („1 234,56”) → string dziesiętny albo null. */
export const optDecimal = z
  .union([z.string(), z.null(), z.undefined()])
  .optional()
  .transform((v, ctx) => {
    if (v === null || v === undefined) return null;
    const s = v.replace(/[\s ]/g, "").replace(",", ".");
    if (s === "") return null;
    if (!/^-?\d+(\.\d+)?$/.test(s)) {
      ctx.addIssue({ code: "custom", message: `Niepoprawna liczba: „${v}”` });
      return z.NEVER;
    }
    return s;
  });

/** Stawka VAT jako ułamek 0–1 (np. 0,23); puste pole → 23%. */
export const optVatRate = optDecimal
  .transform((v) => v ?? "0.23")
  .refine((v) => dec(v).gte(0) && dec(v).lte(1), "VAT: podaj ułamek od 0 do 1, np. 0,23");

export const reqDecimal = (label: string) =>
  optDecimal.refine((v) => v !== null, `${label}: pole wymagane`).transform((v) => v as string);

export const optDate = z
  .union([z.string(), z.null(), z.undefined()])
  .optional()
  .transform((v) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null));

export const checkbox = z.union([z.string(), z.null(), z.undefined()]).optional().transform((v) => v === "on" || v === "true");

/** Identyfikator z adresu strony (np. `?klient=`): tylko pojedynczy poprawny UUID, inaczej undefined. */
const uuidParamSchema = z.string().trim().toLowerCase().pipe(z.uuid());
export function uuidParam(raw: unknown): string | undefined {
  const r = uuidParamSchema.safeParse(raw);
  return r.success ? r.data : undefined;
}

export const optUuid = z
  .union([z.string(), z.null(), z.undefined()])
  .optional()
  .transform((v) => (v && /^[0-9a-f-]{36}$/i.test(v) ? v : null));

/** FormData → obiekt (pola wielokrotne jako tablice, gdy nazwa kończy się na []). */
export function formObject(fd: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of fd.entries()) {
    if (k.startsWith("$ACTION")) continue;
    if (k.endsWith("[]")) {
      const key = k.slice(0, -2);
      const list = (out[key] as unknown[] | undefined) ?? [];
      list.push(v);
      out[key] = list;
    } else out[k] = v;
  }
  return out;
}

export function parseForm<T extends z.ZodType>(schema: T, fd: FormData): { data: z.output<T> } | { error: string } {
  const r = schema.safeParse(formObject(fd));
  if (r.success) return { data: r.data };
  return { error: r.error.issues.map((i) => i.message).join(" · ") };
}

/** Podpowiedź do naruszonego ograniczenia CHECK (nazwa z migracji 0005). */
function constraintHint(name: string | undefined): string {
  if (!name) return "";
  if (/vat_rate/.test(name)) return ": VAT musi być ułamkiem od 0 do 1 (np. 0,23)";
  if (/fx_rate|market_rates_value/.test(name)) return ": kurs musi być większy od 0";
  if (/alloy/.test(name)) return ": próba musi być 585, 750 albo 950";
  if (/pieces/.test(name)) return ": liczba sztuk musi wynosić co najmniej 1";
  if (/margin_rules/.test(name)) return ": mnożnik > 0, masy ≥ 0, „od” ≤ „do”";
  if (/weights|grams|carat/.test(name)) return ": masa nie może być ujemna";
  return ": kwota nie może być ujemna";
}

/** Obsługa błędów w akcjach: uprawnienia i błędy domenowe → komunikat, redirect przepuszczany. */
export async function runAction(fn: () => Promise<ActionResult | void>): Promise<ActionResult> {
  try {
    return (await fn()) ?? {};
  } catch (e) {
    if (e instanceof ForbiddenError) return { error: "Brak uprawnień do tej operacji." };
    // redirect()/notFound() z Next.js rzucają wyjątki z polem digest: przepuszczamy je.
    if (e && typeof e === "object" && "digest" in e) throw e;
    const cause = (e as { cause?: { code?: string; constraint?: string } } | null)?.cause;
    if (cause?.code === "23514") {
      console.error(e);
      return { error: `Wartość spoza dozwolonego zakresu${constraintHint(cause.constraint)}. Popraw dane i zapisz ponownie.` };
    }
    const msg = e instanceof Error ? e.message : String(e);
    if (/unique|duplicate/i.test(msg)) return { error: "Taki rekord już istnieje (duplikat unikalnego pola)." };
    console.error(e);
    return { error: msg };
  }
}
