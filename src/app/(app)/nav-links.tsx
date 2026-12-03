"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";

type Group = { label: string; items: { href: string; label: string }[] };

const ITEM = "block border-l-2 py-1.5 pl-3 pr-2 text-[13px] transition-colors";
const ON = "border-ink font-semibold text-ink";
const OFF = "border-transparent text-stone-600 hover:border-taupe hover:text-ink";

/** dashboard: pozycja „Pulpit” tylko dla osób z pulpitem (seesDashboard). */
export function NavLinks({ groups, footer, dashboard = true }: { groups: Group[]; footer?: ReactNode; dashboard?: boolean }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const active = (href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`));
  return (
    <>
      <button
        className="absolute right-5 top-5 border border-ink px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] md:hidden"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {open ? "Zamknij menu" : "Menu"}
      </button>
      <nav className={`${open ? "block" : "hidden"} px-3 pb-4 md:block`}>
        {dashboard && (
          <Link href="/" onClick={() => setOpen(false)} className={`${ITEM} ${active("/") ? ON : OFF}`}>
            Pulpit
          </Link>
        )}
        {groups.map((g) => (
          <div key={g.label} className="mt-5">
            <div className="eyebrow mb-1 px-3">{g.label}</div>
            {g.items.map((i) => (
              <Link key={i.href} href={i.href} onClick={() => setOpen(false)} className={`${ITEM} ${active(i.href) ? ON : OFF}`}>
                {i.label}
              </Link>
            ))}
          </div>
        ))}
        {footer}
      </nav>
    </>
  );
}
