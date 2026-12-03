import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/server/auth/dal";
import { can, ROLE_LABELS, type Action } from "@/server/auth/policy";
import { logoutAction } from "@/app/login/actions";
import { NavLinks } from "./nav-links";
import { AppShell } from "./app-shell";
import { NAV_COOKIE } from "@/lib/nav";
import { cookies } from "next/headers";

type NavGroup = { label: string; items: { href: string; label: string; perm: Action }[] };

const NAV: NavGroup[] = [
  {
    label: "Sprzedaż i produkcja",
    items: [
      { href: "/zlecenia", label: "Zlecenia pracowni", perm: "orders.read" },
      { href: "/klienci", label: "Klienci", perm: "clients.read" },
      { href: "/leady", label: "Leady", perm: "clients.read" },
      { href: "/produkty", label: "Biżuteria na sprzedaż", perm: "products.read" },
    ],
  },
  {
    label: "Kamienie",
    items: [
      { href: "/zakupy", label: "Zakupy kamieni", perm: "stones.read" },
      { href: "/kamienie", label: "Magazyn / sejf", perm: "stones.read" },
      { href: "/dostawcy", label: "Dostawcy", perm: "stones.read" },
    ],
  },
  {
    label: "Usługi",
    items: [
      { href: "/ekspertyzy", label: "Ekspertyzy", perm: "appraisals.read" },
      { href: "/serwis", label: "Serwis", perm: "service.read" },
      { href: "/skup", label: "Skup złota", perm: "service.read" },
      { href: "/podwykonawcy", label: "Podwykonawcy", perm: "orders.read" },
    ],
  },
  {
    label: "Kalkulatory",
    items: [{ href: "/kalkulatory", label: "Wszystkie kalkulatory", perm: "calculators.use" }],
  },
  {
    label: "Finanse",
    items: [
      { href: "/finanse/pnl", label: "P&L", perm: "finance.read" },
      { href: "/finanse/koszty", label: "Koszty stałe", perm: "finance.read" },
      { href: "/finanse/marze", label: "Raport marż", perm: "finance.read" },
    ],
  },
  {
    label: "Administracja",
    items: [
      { href: "/ustawienia/parametry", label: "Kursy i ceny metali", perm: "rates.read" },
      { href: "/ustawienia/marze", label: "Reguły marży", perm: "rates.read" },
      { href: "/ustawienia/ogolne", label: "Ustawienia", perm: "settings.write" },
      { href: "/ustawienia/uzytkownicy", label: "Użytkownicy", perm: "users.manage" },
      { href: "/import", label: "Import arkusza", perm: "import" },
      { href: "/audyt", label: "Historia zmian", perm: "audit.read" },
    ],
  },
];

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  if (user.role === "contractor") redirect("/portal");

  const groups = NAV.map((g) => ({ label: g.label, items: g.items.filter((i) => can(user.role, i.perm)) })).filter(
    (g) => g.items.length,
  );

  const collapsed = (await cookies()).get(NAV_COOKIE)?.value === "collapsed";

  return (
    <AppShell
      initialCollapsed={collapsed}
      brand={
        <Link href="/" className="group block leading-none">
          <span className="block font-serif text-[22px] text-ink transition-colors group-hover:text-taupe-dark">Ekspert Diamentów</span>
          <span className="eyebrow mt-1.5 block">Master File</span>
        </Link>
      }
      nav={
        <NavLinks
          groups={groups}
          footer={
            <div className="mt-6 border-t border-line px-3 pt-4 text-xs text-stone-600">
              <div className="truncate font-semibold text-ink">{user.name ?? user.email}</div>
              <div className="eyebrow mt-0.5">{ROLE_LABELS[user.role]}</div>
              <form action={logoutAction}>
                <button className="mt-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink underline-offset-4 hover:text-taupe-dark hover:underline">
                  Wyloguj
                </button>
              </form>
            </div>
          }
        />
      }
    >
      {children}
    </AppShell>
  );
}
