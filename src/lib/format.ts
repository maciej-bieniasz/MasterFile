type V = string | number | bigint | { toString(): string } | null | undefined;
const n = (v: Exclude<V, null | undefined>) => Number(String(v));

/** Formatowanie wg NFR-13: spacja tysięcy, przecinek dziesiętny, „zł”, daty DD.MM.RRRR. */
const plnFmt = new Intl.NumberFormat("pl-PL", { style: "currency", currency: "PLN" });
const numFmt = (digits: number) =>
  new Intl.NumberFormat("pl-PL", { minimumFractionDigits: digits, maximumFractionDigits: digits });

export const formatPln = (v: V) =>
  v === null || v === undefined || v === "" ? "–" : plnFmt.format(n(v));

export const formatNum = (v: V, digits = 2) =>
  v === null || v === undefined || v === "" ? "–" : numFmt(digits).format(n(v));

export const formatPct = (v: V) =>
  v === null || v === undefined || v === "" ? "–" : `${numFmt(1).format(n(v) * 100)}%`;

export const formatDate = (iso: string | null | undefined) => {
  if (!iso) return "–";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}.${m}.${y}`;
};
