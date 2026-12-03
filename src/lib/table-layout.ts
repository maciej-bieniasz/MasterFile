/** Układ kolumn tabeli (kolejność + ukryte) zapisywany w ciasteczku; wspólne dla serwera i klienta. */
export type TableLayout = { order: string[]; hidden: string[] };

export const layoutCookie = (id: string) => `mf_cols_${id}`;

export function parseLayout(raw: string | undefined | null): TableLayout | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(decodeURIComponent(raw)) as { o?: unknown; h?: unknown };
    const strings = (x: unknown) => (Array.isArray(x) ? x.filter((s): s is string => typeof s === "string").slice(0, 100) : []);
    return { order: strings(v.o), hidden: strings(v.h) };
  } catch {
    return null;
  }
}

export function serializeLayout(l: TableLayout): string {
  return encodeURIComponent(JSON.stringify({ o: l.order, h: l.hidden }));
}

/**
 * Układ dopasowany do aktualnych kolumn: nieznane klucze odrzucone,
 * nowe kolumny wstawione w domyślnym miejscu z domyślną widocznością.
 */
export function resolveLayout(columns: { key: string; defaultHidden?: boolean }[], saved: TableLayout | null): TableLayout {
  const keys = columns.map((c) => c.key);
  const defaults: TableLayout = { order: keys, hidden: columns.filter((c) => c.defaultHidden).map((c) => c.key) };
  if (!saved) return defaults;
  const known = new Set(saved.order);
  const order = saved.order.filter((k) => keys.includes(k));
  keys.forEach((k, i) => {
    if (known.has(k)) return;
    // Nowa kolumna: za poprzednią kolumną z definicji (albo na początku).
    const prev = keys.slice(0, i).reverse().find((p) => order.includes(p));
    order.splice(prev ? order.indexOf(prev) + 1 : 0, 0, k);
  });
  const hidden = [
    ...saved.hidden.filter((k) => keys.includes(k)),
    ...columns.filter((c) => c.defaultHidden && !known.has(c.key)).map((c) => c.key),
  ];
  // Zawsze co najmniej jedna widoczna kolumna.
  if (hidden.length >= order.length) return defaults;
  return { order, hidden };
}

/** Zapis układu w ciasteczku przeglądarki (null = przywróć domyślny). Tylko po stronie klienta. */
export function saveLayoutCookie(id: string, l: TableLayout | null) {
  document.cookie = l
    ? `${layoutCookie(id)}=${serializeLayout(l)}; path=/; max-age=31536000; samesite=lax`
    : `${layoutCookie(id)}=; path=/; max-age=0; samesite=lax`;
}
