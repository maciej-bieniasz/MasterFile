"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { resolveLayout, saveLayoutCookie, type TableLayout } from "@/lib/table-layout";

/** Klucz sortowania przygotowany na serwerze: liczba (kwoty, daty, %) albo tekst; null = puste. */
export type SortKey = number | string | null;

export interface SortableColumn {
  key: string;
  label: ReactNode;
  align?: "left" | "right" | "center";
  className?: string;
  sortable?: boolean;
  /** Kolumna dostępna w panelu „Kolumny”, ale domyślnie ukryta. */
  defaultHidden?: boolean;
  /** Nazwa w panelu konfiguracji (gdy etykieta nie jest tekstem). */
  title?: string;
}

export interface SortableRow {
  id: string;
  cells: ReactNode[];
  keys: SortKey[];
  href?: string;
}

const collator = new Intl.Collator("pl", { numeric: true, sensitivity: "base" });

function compare(a: SortKey, b: SortKey) {
  // Puste zawsze na końcu, niezależnie od kierunku (obsługiwane wyżej).
  if (typeof a === "number" && typeof b === "number") return a - b;
  if (typeof a === "number") return -1;
  if (typeof b === "number") return 1;
  return collator.compare(String(a), String(b));
}

const alignCls = (a?: string) => (a === "right" ? "text-right" : a === "center" ? "text-center" : "text-left");
const justify = (a?: string) => (a === "right" ? "justify-end" : a === "center" ? "justify-center" : "justify-start");

export function SortableTable({
  columns,
  rows,
  empty = "Brak danych.",
  footer,
  compact,
  maxHeight,
  layoutId,
  initialLayout,
}: {
  columns: SortableColumn[];
  rows: SortableRow[];
  empty?: ReactNode;
  footer?: ReactNode;
  compact?: boolean;
  /** Stała wysokość okna (np. "24rem"): tabela przewija się w środku, nagłówek zostaje u góry. */
  maxHeight?: string;
  /** Włącza przesuwanie i wybór kolumn; układ zapisywany w ciasteczku pod tym identyfikatorem. */
  layoutId?: string;
  /** Układ odczytany z ciasteczka na serwerze (bez mignięcia przy ładowaniu). */
  initialLayout?: TableLayout | null;
}) {
  const [layout, setLayoutState] = useState<TableLayout>(() => resolveLayout(columns, layoutId ? (initialLayout ?? null) : null));
  const [panel, setPanel] = useState(false);
  const [drag, setDrag] = useState<{ from: string; over: string | null } | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const setLayout = (l: TableLayout | null) => {
    const next = l ?? resolveLayout(columns, null);
    setLayoutState(next);
    if (layoutId) saveLayoutCookie(layoutId, l ? next : null);
  };

  useEffect(() => {
    if (!panel) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !panelRef.current?.contains(e.target as Node)) setPanel(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [panel]);

  const indexOf = useMemo(() => new Map(columns.map((c, i) => [c.key, i])), [columns]);
  /** Widoczne kolumny w kolejności użytkownika: indeksy do columns / cells / keys. */
  const visible = layoutId
    ? layout.order.filter((k) => !layout.hidden.includes(k)).map((k) => indexOf.get(k)!).filter((i) => i !== undefined)
    : columns.map((_, i) => i);

  const move = (key: string, target: string | number) => {
    const order = layout.order.filter((k) => k !== key);
    const at = typeof target === "number" ? Math.max(0, Math.min(order.length, target)) : order.indexOf(target);
    order.splice(at < 0 ? order.length : at, 0, key);
    setLayout({ ...layout, order });
  };
  const toggleHidden = (key: string) => {
    const hidden = layout.hidden.includes(key) ? layout.hidden.filter((k) => k !== key) : [...layout.hidden, key];
    if (hidden.length >= layout.order.length) return; // co najmniej jedna kolumna
    setLayout({ ...layout, hidden });
  };
  const nameOf = (c: SortableColumn) => c.title ?? (typeof c.label === "string" ? c.label : c.key);

  const [sort, setSort] = useState<{ col: number; dir: 1 | -1 } | null>(null);

  const sorted = useMemo(() => {
    if (!sort) return rows;
    const { col, dir } = sort;
    return rows
      .map((r, i) => ({ r, i }))
      .sort((x, y) => {
        const a = x.r.keys[col];
        const b = y.r.keys[col];
        const ea = a === null || a === "";
        const eb = b === null || b === "";
        if (ea || eb) return ea && eb ? x.i - y.i : ea ? 1 : -1;
        return compare(a, b) * dir || x.i - y.i;
      })
      .map((x) => x.r);
  }, [rows, sort]);

  const toggle = (col: number) =>
    setSort((s) => (s?.col !== col ? { col, dir: 1 } : s.dir === 1 ? { col, dir: -1 } : null));

  const pad = compact ? "px-2 py-1.5" : "px-3 py-2";

  const table = (
    <div
      className={`border border-line bg-white ${maxHeight ? "overflow-auto overscroll-contain" : "overflow-x-auto"}`}
      style={maxHeight ? { maxHeight } : undefined}
      tabIndex={maxHeight ? 0 : undefined}
      role={maxHeight ? "region" : undefined}
      aria-label={maxHeight ? "Tabela przewijana" : undefined}
    >
      <table className="w-full text-sm">
        <thead className={`border-b border-line bg-mist ${maxHeight ? "sticky top-0 z-10 shadow-[0_1px_0_var(--color-line)]" : ""}`}>
          <tr>
            {visible.map((i) => {
              const c = columns[i];
              const active = sort?.col === i;
              const can = c.sortable !== false && rows.length > 1;
              const dropHere = drag && drag.over === c.key && drag.from !== c.key;
              return (
                <th
                  key={c.key}
                  scope="col"
                  aria-sort={active ? (sort!.dir === 1 ? "ascending" : "descending") : undefined}
                  draggable={!!layoutId}
                  title={layoutId ? "Przeciągnij, aby przesunąć kolumnę" : undefined}
                  onDragStart={layoutId ? (e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", c.key); setDrag({ from: c.key, over: null }); } : undefined}
                  onDragOver={layoutId ? (e) => { if (!drag) return; e.preventDefault(); if (drag.over !== c.key) setDrag({ ...drag, over: c.key }); } : undefined}
                  onDrop={layoutId ? (e) => { e.preventDefault(); if (drag && drag.from !== c.key) move(drag.from, c.key); setDrag(null); } : undefined}
                  onDragEnd={layoutId ? () => setDrag(null) : undefined}
                  className={`eyebrow whitespace-nowrap ${compact ? "px-2 py-2" : "px-3 py-2.5"} ${alignCls(c.align)} ${layoutId ? "cursor-grab active:cursor-grabbing" : ""} ${drag?.from === c.key ? "opacity-40" : ""} ${dropHere ? "shadow-[inset_3px_0_0_var(--color-taupe)]" : ""}`}
                >
                  {can ? (
                    <button
                      type="button"
                      onClick={() => toggle(i)}
                      title="Sortuj"
                      className={`group inline-flex w-full items-center gap-1 uppercase tracking-[inherit] ${justify(c.align)} ${active ? "text-ink" : "hover:text-ink"}`}
                    >
                      <span>{c.label}</span>
                      <span aria-hidden className={`text-[10px] ${active ? "opacity-100" : "opacity-0 group-hover:opacity-50"}`}>
                        {active && sort!.dir === -1 ? "▼" : "▲"}
                      </span>
                    </button>
                  ) : (
                    c.label
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.length === 0 && (
            <tr>
              <td colSpan={visible.length} className="px-3 py-8 text-center text-stone-500">
                {empty}
              </td>
            </tr>
          )}
          {sorted.map((r) => (
            <tr key={r.id} className="border-t border-line/60 text-ink transition-colors hover:bg-cream">
              {visible.map((j, pos) => {
                const cell = r.cells[j];
                return (
                <td key={columns[j].key} className={`${pad} align-top ${alignCls(columns[j].align)} ${columns[j].className ?? ""}`}>
                  {r.href && pos === 0 ? (
                    <Link href={r.href} className="whitespace-nowrap font-semibold text-ink underline-offset-4 hover:text-taupe-dark hover:underline">
                      {cell}
                    </Link>
                  ) : (
                    cell
                  )}
                </td>
                );
              })}
            </tr>
          ))}
        </tbody>
        {footer && <tfoot className="border-t-2 border-line bg-mist font-medium">{footer}</tfoot>}
      </table>
    </div>
  );

  if (!layoutId) return table;

  const hiddenCount = layout.hidden.length;
  return (
    <div>
      <div className="mb-2 flex items-center justify-end gap-3">
        <div ref={panelRef} className="relative">
          <button
            type="button"
            onClick={() => setPanel((p) => !p)}
            aria-expanded={panel}
            className="inline-flex items-center gap-2 border border-line bg-white px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink transition-colors hover:border-ink"
          >
            <span aria-hidden>▦</span> Kolumny
            {hiddenCount > 0 && <span className="text-stone-500">({layout.order.length - hiddenCount}/{layout.order.length})</span>}
          </button>
          {panel && (
            <div className="absolute right-0 z-30 mt-1 w-80 border border-line bg-white p-3 shadow-lg" role="dialog" aria-label="Konfiguracja kolumn">
              <div className="mb-2 flex items-center justify-between">
                <span className="eyebrow">Widoczne kolumny i kolejność</span>
                <button type="button" onClick={() => setLayout(null)} className="text-xs text-stone-600 underline underline-offset-4 hover:text-ink">
                  Domyślne
                </button>
              </div>
              <ul className="max-h-[60vh] overflow-y-auto">
                {layout.order.map((k, pos) => {
                  const c = columns[indexOf.get(k)!];
                  const shown = !layout.hidden.includes(k);
                  return (
                    <li
                      key={k}
                      draggable
                      onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", k); setDrag({ from: k, over: null }); }}
                      onDragOver={(e) => { if (!drag) return; e.preventDefault(); if (drag.over !== k) setDrag({ ...drag, over: k }); }}
                      onDrop={(e) => { e.preventDefault(); if (drag && drag.from !== k) move(drag.from, k); setDrag(null); }}
                      onDragEnd={() => setDrag(null)}
                      className={`flex items-center gap-2 border-t border-line/60 py-1.5 text-sm first:border-t-0 ${drag?.from === k ? "opacity-40" : ""} ${drag && drag.over === k && drag.from !== k ? "shadow-[inset_0_2px_0_var(--color-taupe)]" : ""}`}
                    >
                      <span aria-hidden className="cursor-grab select-none text-stone-400" title="Przeciągnij">⋮⋮</span>
                      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                        <input type="checkbox" checked={shown} onChange={() => toggleHidden(k)} />
                        <span className={`truncate ${shown ? "text-ink" : "text-stone-500"}`}>{nameOf(c)}</span>
                      </label>
                      <button type="button" onClick={() => move(k, pos - 1)} disabled={pos === 0} aria-label={`Przesuń „${nameOf(c)}” wyżej`} className="px-1 text-stone-500 hover:text-ink disabled:opacity-25">↑</button>
                      <button type="button" onClick={() => move(k, pos + 1)} disabled={pos === layout.order.length - 1} aria-label={`Przesuń „${nameOf(c)}” niżej`} className="px-1 text-stone-500 hover:text-ink disabled:opacity-25">↓</button>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-2 text-xs text-stone-500">Kolumny przesuniesz też, przeciągając nagłówek tabeli. Układ zapamiętuje się w tej przeglądarce.</p>
            </div>
          )}
        </div>
      </div>
      {table}
    </div>
  );
}
