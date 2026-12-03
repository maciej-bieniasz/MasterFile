import { can, seesDashboard, type Action, type Subject } from "./auth/policy";

type NavGroup = { label: string; items: { href: string; label: string; perm: Action }[] };

export const NAV: NavGroup[] = [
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
      // Zbiorczy widok prac podwykonawców – tylko admin (pracownik widzi wyłącznie zlecenia).
      { href: "/podwykonawcy", label: "Podwykonawcy", perm: "dictionaries.write" },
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
      { href: "/ustawienia/dostepy", label: "Dostępy pracowników", perm: "users.manage" },
      { href: "/import", label: "Import arkusza", perm: "import" },
      { href: "/audyt", label: "Historia zmian", perm: "audit.read" },
    ],
  },
];

/** Strona startowa: pulpit albo pierwsza dostępna zakładka; null – brak jakiejkolwiek (komunikat na „/”). */
export function homePath(user: Subject): string | null {
  if (seesDashboard(user)) return "/";
  return visibleNav(user)[0]?.items[0]?.href ?? null;
}

/** Menu boczne: tylko pozycje, do których użytkownik ma dostęp; puste sekcje znikają. */
export function visibleNav(user: Subject) {
  return NAV.map((g) => ({
    label: g.label,
    items: g.items.filter((i) => can(user, i.perm)).map(({ href, label }) => ({ href, label })),
  })).filter((g) => g.items.length);
}
