import { isValidElement, type ReactNode } from "react";

/** Tekst widoczny w komórce (rekurencyjnie z elementów React). */
export function nodeText(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number" || typeof node === "bigint") return String(node);
  if (Array.isArray(node)) return node.map(nodeText).join(" ");
  if (isValidElement(node)) return nodeText((node.props as { children?: ReactNode }).children);
  return "";
}

/**
 * Klucz sortowania z wartości komórki:
 *  - „02.12.2026”, „2026-12-02” (+ godzina) → liczba (data),
 *  - „1 234,56 zł”, „-12,5%”, „0,52 ct”, „3,2 g” → liczba,
 *  - „–”, „—”, pusto → null (na koniec),
 *  - inne → tekst.
 */
export function sortKeyOf(value: unknown): number | string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (value instanceof Date) return value.getTime();
  const s = String(value).replace(/\s+/g, " ").trim();
  if (!s || /^[–—-]$/.test(s) || s === "–" || s === "—") return null;

  const pl = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:,?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (pl) return Date.UTC(+pl[3], +pl[2] - 1, +pl[1], +(pl[4] ?? 0), +(pl[5] ?? 0), +(pl[6] ?? 0));
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
  if (iso) return Date.UTC(+iso[1], +iso[2] - 1, +iso[3], +(iso[4] ?? 0), +(iso[5] ?? 0));

  const num = s
    .replace(/[   ]/g, "")
    .replace(/(zł|pln|usd|eur|\$|€|%|ct|g|szt\.?|dni)$/i, "")
    .replace(",", ".");
  if (/^[-−]?\d+(\.\d+)?$/.test(num)) return Number(num.replace("−", "-"));
  return s.toLocaleLowerCase("pl");
}
