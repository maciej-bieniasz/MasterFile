/** Klucz deduplikacji klienta: małe litery, bez znaków diakrytycznych, tylko litery i cyfry. */
export function normalizeName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ł/g, "l")
    .replace(/Ł/g, "l")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

/** Telefon: same cyfry, bez prefiksu 48 dla numerów 11-cyfrowych. */
export function normalizePhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const d = phone.replace(/\D/g, "");
  if (!d) return null;
  return d.length === 11 && d.startsWith("48") ? d.slice(2) : d;
}

export const LABS = ["GIA", "IGI", "HRD", "GCAL", "AGS", "EGL", "GRS", "SSEF", "GUBELIN"] as const;

/**
 * Numer certyfikatu znormalizowany do postaci „LAB NUMER” (np. „GIA 6532741113”),
 * żeby „GIA6532741113”, „gia 6532741113” i „6532741113 (GIA)” dawały ten sam klucz.
 */
export function normalizeCertificate(raw: string | null | undefined): { lab: string | null; number: string; key: string } | null {
  if (!raw) return null;
  const s = raw.toUpperCase().replace(/\s+/g, " ").trim();
  if (!s || /^(N\/?A|BRAK|NONE|-)$/.test(s)) return null;
  const lab = LABS.find((l) => s.includes(l)) ?? null;
  const m = s.match(/(?:LG)?\d{6,}/);
  if (!m) return null;
  const number = m[0];
  return { lab, number, key: `${lab ?? "?"} ${number}` };
}

/** Rozpoznawanie parametrów kamienia z opisu („Round VG EX VG 0.3ct M VS2 None”, „Emerald 0.6 ct, H, VS1, GIA”). */
export function parseStoneDescription(desc: string | null | undefined) {
  if (!desc) return {};
  const s = desc.replace(/\s+/g, " ");
  const shape = s.match(/\b(Round|Oval|Emerald|Princess|Cushion|Pear|Marquise|Radiant|Asscher|Heart|Baguette)\b/i)?.[1];
  const carat = s.match(/(\d+[.,]\d+)\s*ct/i)?.[1]?.replace(",", ".");
  const clarity = s.match(/\b(FL|IF|VVS1|VVS2|VS1|VS2|SI1|SI2|SI3|I1|I2|I3)\b/)?.[1];
  const color = s.match(/(?:^|[\s,/])([D-M])(?=[\s,/]|$)/)?.[1];
  const lab = LABS.find((l) => new RegExp(`\\b${l}\\b`, "i").test(s)) ?? null;
  return {
    shape: shape ? shape[0].toUpperCase() + shape.slice(1).toLowerCase() : undefined,
    carat,
    clarity,
    color,
    lab,
  };
}
