"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { Badge, type BadgeColor } from "./ui";

/** Opcja listy wyboru. color / swatch: wartość pokazana jako kolorowa etykieta albo z próbką koloru. */
export type ListOption = { value: string; label: string; color?: BadgeColor; swatch?: string };

/** Wartość opcji: kolorowa etykieta, próbka koloru albo zwykły tekst. */
export function OptionChip({ option, empty = "–" }: { option: ListOption | undefined | null; empty?: ReactNode }) {
  if (!option) return <span className="text-stone-400">{empty}</span>;
  if (option.swatch)
    return (
      <span className="inline-flex min-w-0 items-center gap-1.5">
        <span aria-hidden className="h-3 w-3 shrink-0 rounded-full border border-black/15" style={{ background: option.swatch }} />
        <span className="truncate">{option.label}</span>
      </span>
    );
  if (option.color) return <Badge color={option.color}>{option.label}</Badge>;
  return <span className="truncate">{option.label}</span>;
}

export function Chevron({ open, className = "" }: { open?: boolean; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 10 6" className={`h-1.5 w-2.5 shrink-0 transition-transform ${open ? "rotate-180" : ""} ${className}`}>
      <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

const norm = (s: string) => s.toLocaleLowerCase("pl").normalize("NFD").replace(/\p{Diacritic}/gu, "");

/**
 * Rozwijana lista opcji jako warstwa nad stroną (nie obcinają jej przewijane tabele).
 * Klawiatura: ↑ ↓ Home End Enter Esc; przy długich listach pole wyszukiwania.
 */
export function OptionList({
  anchor,
  label,
  items,
  current,
  emptyLabel = "brak",
  onChoose,
  onClose,
}: {
  anchor: RefObject<HTMLElement | null>;
  label: string;
  /** null = pozycja „pusta” (brak wartości). */
  items: (ListOption | null)[];
  current: string | null;
  emptyLabel?: ReactNode;
  onChoose: (value: string | null) => void;
  onClose: (focusAnchor: boolean) => void;
}) {
  const listId = useId();
  const searchable = items.length > 10;
  const [query, setQuery] = useState("");
  const shown = query ? items.filter((o) => o && norm(o.label).includes(norm(query))) : items;
  const initial = Math.max(0, items.findIndex((o) => (o?.value ?? null) === current));
  const [active, setActive] = useState(initial);
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const activeIdx = Math.min(active, Math.max(0, shown.length - 1));

  useLayoutEffect(() => {
    const place = () => {
      const a = anchor.current?.getBoundingClientRect();
      if (!a) return;
      const h = boxRef.current?.offsetHeight ?? 0;
      const below = a.bottom + 4 + h <= window.innerHeight - 8 || a.top - 4 - h < 8;
      const width = Math.max(a.width, 180);
      setPos({ top: below ? a.bottom + 4 : a.top - 4 - h, left: Math.min(a.left, window.innerWidth - width - 8), width });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [anchor, searchable]);

  // Fokus dopiero, gdy lista jest widoczna (ukrytego elementu nie da się aktywować).
  const placed = pos !== null;
  useEffect(() => {
    if (placed) (searchable ? searchRef.current : listRef.current)?.focus({ preventScroll: true });
  }, [placed, searchable]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!boxRef.current?.contains(t) && !anchor.current?.contains(t)) onClose(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [anchor, onClose]);

  useEffect(() => {
    document.getElementById(`${listId}-${activeIdx}`)?.scrollIntoView({ block: "nearest" });
  }, [activeIdx, listId]);

  const onKey = (e: React.KeyboardEvent) => {
    const last = shown.length - 1;
    const keys: Record<string, () => void> = {
      Escape: () => onClose(true),
      ArrowDown: () => setActive(Math.min(last, activeIdx + 1)),
      ArrowUp: () => setActive(Math.max(0, activeIdx - 1)),
      Home: () => !searchable && setActive(0),
      End: () => !searchable && setActive(last),
      Enter: () => shown.length && onChoose(shown[activeIdx]?.value ?? null),
    };
    if (e.key === " " && !searchable) keys[" "] = keys.Enter;
    if (keys[e.key]) {
      e.preventDefault();
      e.stopPropagation();
      keys[e.key]();
    } else if (e.key === "Tab") onClose(false);
  };

  // Portal: lista poza etykietą pola i poza przewijanymi kontenerami.
  return createPortal(
    <div
      ref={boxRef}
      onKeyDown={onKey}
      style={pos ? { position: "fixed", top: pos.top, left: pos.left, minWidth: pos.width } : { position: "fixed", top: 0, left: 0, visibility: "hidden" }}
      className="z-50 max-w-[min(28rem,calc(100vw-16px))] border border-line bg-white text-ink shadow-[0_8px_24px_rgba(15,11,5,0.12)]"
    >
      <div className="eyebrow px-3 pb-1 pt-2">{label}</div>
      {searchable && (
        <div className="px-2 pb-1.5">
          <input
            ref={searchRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            placeholder="Szukaj…"
            aria-label={`Szukaj: ${label}`}
            aria-controls={listId}
            aria-activedescendant={shown.length ? `${listId}-${activeIdx}` : undefined}
            className="h-8 w-full border border-line bg-cream/40 px-2 text-sm placeholder:text-stone-400 focus:border-taupe focus:outline-none"
          />
        </div>
      )}
      <ul
        ref={listRef}
        id={listId}
        role="listbox"
        aria-label={label}
        aria-activedescendant={shown.length ? `${listId}-${activeIdx}` : undefined}
        tabIndex={-1}
        className="max-h-72 overflow-y-auto pb-1 focus:outline-none"
      >
        {shown.length === 0 && <li className="px-3 py-2 text-sm text-stone-500">Brak wyników</li>}
        {shown.map((o, i) => {
          const selected = (o?.value ?? null) === current;
          return (
            <li
              key={o?.value ?? "__empty"}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={selected}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onChoose(o?.value ?? null)}
              className={`flex cursor-pointer items-center justify-between gap-4 px-3 py-1.5 text-sm ${i === activeIdx ? "bg-mist" : ""}`}
            >
              {o ? <OptionChip option={o} /> : <span className="text-stone-500">{emptyLabel}</span>}
              <span aria-hidden className={`text-xs ${selected ? "" : "invisible"}`}>
                ✓
              </span>
            </li>
          );
        })}
      </ul>
    </div>,
    document.body,
  );
}

/**
 * Lista wyboru do formularzy – zamiennik <select> w stylu aplikacji.
 * Wartość trafia do formularza pod `name` (działa z server actions i formularzami GET),
 * obsługuje `required` i reset formularza.
 */
export function Select({
  name,
  defaultValue,
  options,
  allowEmpty = true,
  emptyLabel = "–",
  label,
  required,
  disabled,
  size = "md",
  className = "",
  onChange,
}: {
  name: string;
  defaultValue?: string | null;
  options: ListOption[];
  allowEmpty?: boolean;
  emptyLabel?: string;
  /** Nazwa listy (nagłówek menu i etykieta dla czytników ekranu). */
  label: string;
  required?: boolean;
  disabled?: boolean;
  size?: "sm" | "md";
  className?: string;
  onChange?: (value: string | null) => void;
}) {
  const initial = defaultValue ?? (allowEmpty ? null : (options[0]?.value ?? null));
  const [value, setValue] = useState<string | null>(initial);
  // Nowa wartość domyślna z serwera (np. po filtrowaniu) zastępuje wybór.
  const [prevDefault, setPrevDefault] = useState(initial);
  if (prevDefault !== initial) {
    setPrevDefault(initial);
    setValue(initial);
  }
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // React resetuje formularz po akcji serwera – wracamy do wartości domyślnej.
  useEffect(() => {
    const form = inputRef.current?.form;
    if (!form) return;
    const reset = () => setValue(initial);
    form.addEventListener("reset", reset);
    return () => form.removeEventListener("reset", reset);
  }, [initial]);

  const current = options.find((o) => o.value === value);
  const items: (ListOption | null)[] = allowEmpty ? [null, ...options] : options;
  const close = (focus: boolean) => {
    setOpen(false);
    if (focus) buttonRef.current?.focus();
  };

  return (
    <span className={`relative block ${className}`}>
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
            e.preventDefault();
            setOpen(true);
          }
        }}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}: ${current?.label ?? emptyLabel}`}
        className={`flex w-full items-center justify-between gap-2 border bg-white text-left text-sm text-ink transition-colors focus:border-taupe focus:outline-none disabled:cursor-not-allowed disabled:bg-mist disabled:text-stone-500 ${
          size === "sm" ? "h-8 px-2" : "h-[38px] px-3"
        } ${open ? "border-ink" : "border-line hover:border-taupe"}`}
      >
        <span className="flex min-w-0 items-center">
          <OptionChip option={current} empty={emptyLabel} />
        </span>
        <Chevron open={open} className={open ? "text-ink" : "text-stone-400"} />
      </button>
      {/* Pole formularza: wartość + walidacja „wymagane” (ukryte wizualnie). */}
      <input
        ref={inputRef}
        name={name}
        value={value ?? ""}
        required={required}
        onChange={() => {}}
        onFocus={() => buttonRef.current?.focus()}
        tabIndex={-1}
        aria-hidden
        className="pointer-events-none absolute bottom-0 left-1/2 h-px w-px opacity-0"
      />
      {open && (
        <OptionList
          anchor={buttonRef}
          label={label}
          items={items}
          current={value}
          emptyLabel={emptyLabel}
          onClose={close}
          onChoose={(v) => {
            setValue(v);
            onChange?.(v);
            close(true);
          }}
        />
      )}
    </span>
  );
}
