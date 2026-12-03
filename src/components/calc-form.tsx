"use client";

import { useActionState, type ReactNode } from "react";

export interface CalcResult {
  error?: string;
  /** Wiersze wyniku: [etykieta, wartość sformatowana, wyróżnienie?]. */
  rows?: [string, string, boolean?][];
  notes?: string[];
  saved?: boolean;
}

/** Formularz kalkulatora: wynik obok pól, przycisk „policz” i „policz i zapisz”. */
export function CalcForm({
  action,
  children,
  canSave = true,
  extraButtons,
}: {
  action: (prev: CalcResult, fd: FormData) => Promise<CalcResult>;
  children: ReactNode;
  canSave?: boolean;
  extraButtons?: ReactNode;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
      <form action={formAction} className="space-y-4 border border-line bg-white p-5">
        {children}
        <div className="flex flex-wrap gap-2">
          <button disabled={pending} className="inline-flex items-center justify-center border border-taupe bg-taupe px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-white transition-colors hover:border-ink hover:bg-ink disabled:opacity-50">
            {pending ? "Liczę…" : "Policz"}
          </button>
          {canSave && (
            <button
              name="save"
              value="1"
              disabled={pending}
              className="inline-flex items-center justify-center border border-ink bg-transparent px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink transition-colors hover:bg-ink hover:text-white disabled:opacity-50"
            >
              Policz i zapisz z parametrami
            </button>
          )}
          {extraButtons}
        </div>
      </form>
      <section className="space-y-3 border border-line bg-white p-5" aria-live="polite">
        <h2 className="text-xl text-ink">Wynik</h2>
        {state.error && <p className="border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{state.error}</p>}
        {!state.rows && !state.error && <p className="text-sm text-stone-500">Uzupełnij dane i kliknij „Policz”.</p>}
        {state.rows && (
          <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm">
            {state.rows.map(([k, v, strong], i) => (
              <div key={i} className="contents">
                <dt className={strong ? "font-semibold" : "text-stone-600"}>{k}</dt>
                <dd className={`text-right tabular-nums ${strong ? "text-lg font-semibold" : ""}`}>{v}</dd>
              </div>
            ))}
          </dl>
        )}
        {state.notes?.map((n, i) => (
          <p key={i} className="text-xs text-stone-500">
            {n}
          </p>
        ))}
        {state.saved && <p className="border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">Wycena zapisana razem z parametrami z dnia wyceny.</p>}
      </section>
    </div>
  );
}
