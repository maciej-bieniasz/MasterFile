"use client";

import { useActionState, type ReactNode } from "react";

export interface ActionResult {
  error?: string;
  ok?: string;
}

/**
 * Formularz wywołujący akcję serwera: pokazuje błąd lub komunikat sukcesu,
 * blokuje przycisk w trakcie zapisu. Akcja może też wykonać redirect().
 */
export function ActionForm({
  action,
  children,
  submitLabel = "Zapisz",
  className,
  confirm,
  hideSubmit,
}: {
  action: (prev: ActionResult, fd: FormData) => Promise<ActionResult>;
  children: ReactNode;
  submitLabel?: string;
  className?: string;
  confirm?: string;
  hideSubmit?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form
      action={formAction}
      className={className ?? "space-y-4"}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {children}
      {state.error && <p className="border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">{state.error}</p>}
      {state.ok && <p className="border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900" role="status">{state.ok}</p>}
      {!hideSubmit && (
        <button disabled={pending} className="inline-flex items-center justify-center border border-taupe bg-taupe px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-white transition-colors hover:border-ink hover:bg-ink disabled:opacity-50">
          {pending ? "Zapisywanie…" : submitLabel}
        </button>
      )}
    </form>
  );
}
