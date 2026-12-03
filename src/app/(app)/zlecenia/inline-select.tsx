"use client";

import { useRef, useState, useTransition } from "react";
import { Chevron, OptionChip, OptionList, type ListOption } from "@/components/listbox";
import { updateOrderFieldAction } from "./actions";

export type InlineOption = ListOption;

/**
 * Komórka listy zleceń edytowana w miejscu: kliknięcie otwiera listę opcji
 * (ta sama co w formularzach), wybór zapisuje się od razu.
 */
export function InlineSelect({
  orderId,
  field,
  value,
  options,
  allowEmpty = true,
  label,
}: {
  orderId: string;
  field: "status" | "priority" | "goldColor" | "alloy";
  value: string | null;
  options: ListOption[];
  allowEmpty?: boolean;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  // Wybrana wartość widoczna od razu, zanim serwer odświeży listę.
  const [optimistic, setOptimistic] = useState<string | null | undefined>(undefined);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const current = optimistic !== undefined ? optimistic : value;
  const currentOption = options.find((o) => o.value === current);

  const close = (focus: boolean) => {
    setOpen(false);
    if (focus) buttonRef.current?.focus();
  };

  const choose = (next: string | null) => {
    close(true);
    if (next === (value ?? null)) return;
    setError(null);
    setOptimistic(next);
    startTransition(async () => {
      const res = await updateOrderFieldAction(orderId, field, next);
      if (res.error) setError(res.error);
      setOptimistic(undefined);
    });
  };

  return (
    <span className="inline-flex flex-col items-start gap-0.5">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        disabled={pending}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}: ${currentOption?.label ?? "brak"} – zmień`}
        title={`Zmień: ${label}`}
        className={`group -mx-1.5 inline-flex items-center gap-1.5 whitespace-nowrap border px-1.5 py-1 text-left transition-colors ${
          open ? "border-ink bg-white" : "border-transparent hover:border-line hover:bg-white"
        } ${pending ? "cursor-wait opacity-50" : ""}`}
      >
        <OptionChip option={currentOption} />
        <Chevron open={open} className={open ? "text-ink" : "text-stone-400 group-hover:text-ink"} />
      </button>
      {error && <span className="text-[11px] text-red-700">{error}</span>}
      {open && (
        <OptionList
          anchor={buttonRef}
          label={label}
          items={allowEmpty ? [null, ...options] : options}
          current={current ?? null}
          onChoose={choose}
          onClose={close}
        />
      )}
    </span>
  );
}
