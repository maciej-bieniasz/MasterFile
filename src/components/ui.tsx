import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import type { TableLayout } from "@/lib/table-layout";
import { SortableTable, type SortableRow } from "./sortable-table";
import { nodeText, sortKeyOf } from "@/lib/sort-key";
import { Select, type ListOption } from "./listbox";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

export function PageHeader({
  title,
  description,
  actions,
  back,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3 border-b border-line pb-4">
      <div>
        {back && (
          <Link href={back.href} className="eyebrow hover:text-ink">
            ← {back.label}
          </Link>
        )}
        <h1 className="mt-1 text-3xl leading-tight text-ink">{title}</h1>
        {description && <p className="mt-1 max-w-3xl text-sm text-stone-600">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ title, children, className, actions }: { title?: ReactNode; children: ReactNode; className?: string; actions?: ReactNode }) {
  return (
    <section className={cx("border border-line bg-white p-5", className)}>
      {(title || actions) && (
        <div className="mb-4 flex items-center justify-between gap-2">
          {title && <h2 className="text-xl leading-snug text-ink">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

/** Przyciski jak na stronie: taupe, ostre rogi, wersaliki z rozstrzeleniem. */
const BTN = {
  primary: "border border-taupe bg-taupe text-white hover:border-ink hover:bg-ink",
  secondary: "border border-ink bg-transparent text-ink hover:bg-ink hover:text-white",
  danger: "border border-red-700 bg-white text-red-800 hover:bg-red-700 hover:text-white",
};
const BTN_BASE = "inline-flex items-center justify-center px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] transition-colors";

export function ButtonLink({ href, children, variant = "secondary" }: { href: string; children: ReactNode; variant?: keyof typeof BTN }) {
  return (
    <Link href={href} className={cx(BTN_BASE, BTN[variant])}>
      {children}
    </Link>
  );
}

export function Button({
  children,
  variant = "primary",
  name,
  value,
  formAction,
  disabled,
}: {
  children: ReactNode;
  variant?: keyof typeof BTN;
  name?: string;
  value?: string;
  formAction?: (fd: FormData) => void | Promise<void>;
  disabled?: boolean;
}) {
  return (
    <button
      name={name}
      value={value}
      formAction={formAction}
      disabled={disabled}
      className={cx(BTN_BASE, "disabled:opacity-50", BTN[variant])}
    >
      {children}
    </button>
  );
}

const BADGE = {
  gray: "border-line bg-mist text-stone-700",
  green: "border-emerald-200 bg-emerald-50 text-emerald-900",
  amber: "border-amber-200 bg-amber-50 text-amber-900",
  red: "border-red-200 bg-red-50 text-red-900",
  blue: "border-sky-200 bg-sky-50 text-sky-900",
  violet: "border-violet-200 bg-violet-50 text-violet-900",
};
export type BadgeColor = keyof typeof BADGE;

export function Badge({ children, color = "gray" }: { children: ReactNode; color?: BadgeColor }) {
  return <span className={cx("inline-block whitespace-nowrap border px-2 py-0.5 text-[11px] font-medium tracking-wide", BADGE[color])}>{children}</span>;
}

export interface Column<T> {
  key: string;
  label: ReactNode;
  align?: "left" | "right" | "center";
  render: (row: T) => ReactNode;
  className?: string;
  /** Wartość do sortowania; domyślnie widoczny tekst komórki (kwoty, daty i liczby rozpoznawane automatycznie). */
  sortValue?: (row: T) => unknown;
  /** Kolumna dostępna w panelu „Kolumny”, ale domyślnie ukryta (tylko z layoutId). */
  defaultHidden?: boolean;
  /** Nazwa w panelu „Kolumny”, gdy etykieta nie jest tekstem. */
  title?: string;
  /** false = kolumna bez sortowania (domyślnie: każda kolumna z nagłówkiem). */
  sortable?: boolean;
}

/** Tabela danych: każda kolumna z nagłówkiem sortowana kliknięciem (rosnąco → malejąco → bez sortowania). */
export function DataTable<T>({
  columns,
  rows,
  rowHref,
  empty = "Brak danych.",
  footer,
  maxHeight,
  layoutId,
  initialLayout,
}: {
  columns: Column<T>[];
  rows: T[];
  rowHref?: (row: T) => string;
  /** Włącza przesuwanie i wybór kolumn (układ w ciasteczku). */
  layoutId?: string;
  initialLayout?: TableLayout | null;
  empty?: ReactNode;
  footer?: ReactNode;
  /** Okno o stałej wysokości z przewijaniem (np. "24rem"). */
  maxHeight?: string;
}) {
  const data: SortableRow[] = rows.map((r, i) => {
    const content = columns.map((c) => c.render(r));
    return {
      id: String(i),
      // Tablica elementów przekazywana do komponentu klienckiego: każdy element musi mieć klucz.
      cells: content.map((node, j) => <Fragment key={columns[j].key}>{node}</Fragment>),
      keys: columns.map((c, j) => sortKeyOf(c.sortValue ? c.sortValue(r) : nodeText(content[j]))),
      href: rowHref?.(r),
    };
  });
  return (
    <SortableTable
      columns={columns.map((c) => ({
        key: c.key,
        label: c.label,
        align: c.align,
        className: c.className,
        defaultHidden: c.defaultHidden,
        title: c.title,
        sortable: c.sortable ?? !(c.label === "" || c.label === null || c.label === undefined),
      }))}
      rows={data}
      empty={empty}
      footer={footer}
      maxHeight={maxHeight}
      layoutId={layoutId}
      initialLayout={initialLayout}
    />
  );
}

/** Pasek filtrów jako zwykły formularz GET (działa bez JavaScriptu). */
export function FilterBar({ children, action }: { children: ReactNode; action?: string }) {
  return (
    <form method="get" action={action} className="mb-4 flex flex-wrap items-end gap-2">
      {children}
      <button className={cx(BTN_BASE, BTN.secondary, "h-[38px]")}>Filtruj</button>
    </form>
  );
}

export function SearchInput({ defaultValue, placeholder = "Szukaj…" }: { defaultValue?: string; placeholder?: string }) {
  return (
    <input
      name="q"
      defaultValue={defaultValue}
      placeholder={placeholder}
      aria-label="Szukaj"
      className="h-[38px] w-64 border border-line bg-white px-3 text-sm text-ink placeholder:text-stone-400 focus:border-taupe"
    />
  );
}

export function FilterSelect({
  name,
  label,
  options,
  defaultValue,
  allowEmpty = true,
  emptyLabel = "wszystkie",
}: {
  name: string;
  label: string;
  options: ListOption[];
  defaultValue?: string;
  allowEmpty?: boolean;
  emptyLabel?: string;
}) {
  return (
    <label className="flex min-w-40 flex-col gap-1">
      <span className="eyebrow">{label}</span>
      <Select name={name} label={label} defaultValue={defaultValue || null} options={options} allowEmpty={allowEmpty} emptyLabel={emptyLabel} />
    </label>
  );
}

export function Pagination({ page, pageSize, total, params }: { page: number; pageSize: number; total: number; params: Record<string, string | undefined> }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return <p className="mt-2 text-xs text-stone-500">{total} pozycji</p>;
  const href = (p: number) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) sp.set(k, v);
    sp.set("strona", String(p));
    return `?${sp.toString()}`;
  };
  return (
    <div className="mt-3 flex items-center gap-4 text-sm">
      <span className="text-xs text-stone-500">{total} pozycji</span>
      {page > 1 && <Link className="hover:text-taupe-dark" href={href(page - 1)}>← poprzednia</Link>}
      <span>
        {page} / {pages}
      </span>
      {page < pages && <Link className="hover:text-taupe-dark" href={href(page + 1)}>następna →</Link>}
    </div>
  );
}

export function DefinitionList({ items }: { items: [ReactNode, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[minmax(8rem,auto)_1fr] gap-x-4 gap-y-1.5 text-sm">
      {items.map(([k, v], i) => (
        <div key={i} className="contents">
          <dt className="text-stone-500">{k}</dt>
          <dd>{v ?? "–"}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="h-full border border-line bg-white p-4 transition-colors hover:border-taupe">
      <div className="eyebrow">{label}</div>
      <div className="mt-2 text-xl font-medium leading-none tabular-nums text-ink">{value}</div>
      {hint && <div className="text-xs text-stone-500">{hint}</div>}
    </div>
  );
}

export function Tabs({ tabs, active }: { tabs: { href: string; label: string; key: string }[]; active: string }) {
  return (
    <div className="mb-5 flex gap-6 border-b border-line">
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          className={cx(
            "-mb-px border-b-2 pb-2 text-[11px] font-semibold uppercase tracking-[0.12em]",
            t.key === active ? "border-ink text-ink" : "border-transparent text-stone-500 hover:text-ink",
          )}
        >
          {t.label}
        </Link>
      ))}
    </div>
  );
}
