"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { NAV_COOKIE } from "@/lib/nav";

/**
 * Układ aplikacji z chowanym menu bocznym (desktop).
 * Stan zapisywany w ciasteczku, więc serwer renderuje od razu właściwy układ (bez mignięcia).
 * Skrót: Ctrl+B / ⌘B. Na telefonie menu działa jak dotąd (rozwijane przyciskiem „Menu”).
 */
export function AppShell({
  initialCollapsed,
  brand,
  nav,
  children,
  admin = false,
}: {
  initialCollapsed: boolean;
  brand: ReactNode;
  nav: ReactNode;
  children: ReactNode;
  /** Administrator: menu w odcieniu „sand”, żeby było widać, że pracuje się z pełnymi uprawnieniami. */
  admin?: boolean;
}) {
  const [collapsed, setCollapsed] = useState(initialCollapsed);

  const toggle = useCallback(() => {
    setCollapsed((c) => {
      const next = !c;
      document.cookie = `${NAV_COOKIE}=${next ? "collapsed" : "open"}; path=/; max-age=31536000; samesite=lax`;
      return next;
    });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "b") {
        const t = e.target as HTMLElement | null;
        if (t?.closest("input, textarea, select, [contenteditable=true]")) return;
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside
        id="menu-boczne"
        data-role={admin ? "admin" : "staff"}
        className={`relative border-b border-line ${admin ? "bg-sand" : "bg-white"} md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0 md:overflow-y-auto md:border-b-0 md:border-r ${collapsed ? "md:hidden" : ""}`}
      >
        <div className="flex items-start justify-between gap-2 px-5 pb-4 pt-5">
          {brand}
          <button
            type="button"
            onClick={toggle}
            aria-controls="menu-boczne"
            aria-expanded={!collapsed}
            title="Schowaj menu (Ctrl+B)"
            className="hidden h-8 w-8 shrink-0 items-center justify-center border border-line text-base leading-none text-stone-600 transition-colors hover:border-ink hover:text-ink md:inline-flex"
          >
            <span aria-hidden>«</span>
            <span className="sr-only">Schowaj menu</span>
          </button>
        </div>
        {nav}
      </aside>

      {collapsed && (
        <button
          type="button"
          onClick={toggle}
          aria-controls="menu-boczne"
          aria-expanded={false}
          title="Pokaż menu (Ctrl+B)"
          className="fixed left-3 top-3 z-30 hidden items-center gap-2 border border-ink bg-white px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink shadow-sm transition-colors hover:bg-ink hover:text-white md:inline-flex"
        >
          <span aria-hidden className="text-sm leading-none">☰</span> Menu
        </button>
      )}

      <main
        className={`w-full min-w-0 flex-1 px-4 py-6 md:py-8 ${collapsed ? "md:px-8 md:pt-16" : "mx-auto max-w-[1500px] md:px-8"}`}
      >
        {children}
      </main>
    </div>
  );
}
