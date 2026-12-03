import type { ReactNode } from "react";
import { Select, type ListOption } from "./listbox";
import { cx } from "./ui";

const FIELD = "w-full border border-line bg-white px-3 text-sm text-ink placeholder:text-stone-400 focus:border-taupe disabled:bg-mist disabled:text-stone-500";
const INPUT = `${FIELD} h-[38px]`;

type Common = { label: ReactNode; name: string; hint?: ReactNode; className?: string; required?: boolean; disabled?: boolean };

function Wrap({ label, hint, className, children, required }: Omit<Common, "name"> & { children: ReactNode }) {
  return (
    <label className={cx("flex flex-col gap-1 text-sm", className)}>
      <span className="eyebrow">
        {label}
        {required && <span className="text-red-700"> *</span>}
      </span>
      {children}
      {hint && <span className="text-xs text-stone-500">{hint}</span>}
    </label>
  );
}

export function TextField({ defaultValue, type = "text", placeholder, ...c }: Common & { defaultValue?: string | null; type?: string; placeholder?: string }) {
  return (
    <Wrap {...c}>
      <input name={c.name} type={type} defaultValue={defaultValue ?? ""} placeholder={placeholder} required={c.required} disabled={c.disabled} className={INPUT} />
    </Wrap>
  );
}

/** Pole liczbowe przyjmujące polski zapis (przecinek, spacje). */
export function NumberField({ defaultValue, suffix, ...c }: Common & { defaultValue?: { toString(): string } | null; suffix?: string }) {
  const v = defaultValue === null || defaultValue === undefined ? "" : String(defaultValue).replace(".", ",");
  return (
    <Wrap {...c}>
      <span className="flex items-center gap-1">
        <input name={c.name} defaultValue={v} inputMode="decimal" required={c.required} disabled={c.disabled} className={cx(INPUT, "tabular-nums")} />
        {suffix && <span className="whitespace-nowrap text-xs text-stone-500">{suffix}</span>}
      </span>
    </Wrap>
  );
}

export function DateField({ defaultValue, ...c }: Common & { defaultValue?: string | null }) {
  return (
    <Wrap {...c}>
      <input name={c.name} type="date" defaultValue={defaultValue ?? ""} required={c.required} disabled={c.disabled} className={INPUT} />
    </Wrap>
  );
}

export function SelectField({
  options,
  defaultValue,
  allowEmpty = true,
  emptyLabel = "–",
  ...c
}: Common & { options: ListOption[]; defaultValue?: string | null; allowEmpty?: boolean; emptyLabel?: string }) {
  return (
    <Wrap {...c}>
      <Select
        name={c.name}
        label={typeof c.label === "string" ? c.label : c.name}
        defaultValue={defaultValue}
        options={options}
        allowEmpty={allowEmpty}
        emptyLabel={emptyLabel}
        required={c.required}
        disabled={c.disabled}
      />
    </Wrap>
  );
}

export function TextArea({ defaultValue, rows = 3, ...c }: Common & { defaultValue?: string | null; rows?: number }) {
  return (
    <Wrap {...c}>
      <textarea name={c.name} defaultValue={defaultValue ?? ""} rows={rows} disabled={c.disabled} className={cx(FIELD, "py-2 leading-relaxed")} />
    </Wrap>
  );
}

export function Checkbox({ label, name, defaultChecked, hint }: { label: ReactNode; name: string; defaultChecked?: boolean | null; hint?: ReactNode }) {
  return (
    <label className="flex items-start gap-2 text-sm">
      <input type="checkbox" name={name} defaultChecked={Boolean(defaultChecked)} className="mt-0.5 h-4 w-4" />
      <span>
        {label}
        {hint && <span className="block text-xs text-stone-500">{hint}</span>}
      </span>
    </label>
  );
}

export function FieldGrid({ children, cols = 3 }: { children: ReactNode; cols?: 2 | 3 | 4 }) {
  const c = { 2: "sm:grid-cols-2", 3: "sm:grid-cols-2 lg:grid-cols-3", 4: "sm:grid-cols-2 lg:grid-cols-4" }[cols];
  return <div className={cx("grid grid-cols-1 gap-3", c)}>{children}</div>;
}

export function Fieldset({ legend, children }: { legend: ReactNode; children: ReactNode }) {
  return (
    <fieldset className="border border-line p-4">
      <legend className="eyebrow px-2">{legend}</legend>
      {children}
    </fieldset>
  );
}
