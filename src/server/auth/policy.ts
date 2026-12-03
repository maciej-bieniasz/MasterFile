/**
 * Macierz uprawnień (docs/wymagania.md, rozdz. 2.1). Jedno miejsce decyzji,
 * używane przez strony, akcje serwera, eksporty i PDF.
 */
export type Role = "admin" | "staff" | "contractor";

export const ACTIONS = [
  "clients.read",
  "clients.write",
  "dictionaries.write", // dostawcy, podwykonawcy, słowniki
  "stones.read",
  "stones.write",
  "orders.read",
  "orders.write",
  "orders.finance", // kwoty, koszty, marża, faktury zleceń
  "products.read",
  "products.write",
  "appraisals.read",
  "appraisals.write",
  "service.read",
  "service.write",
  "calculators.use",
  "rates.read",
  "rates.write", // ręczne kursy
  "margins.write",
  "settings.write",
  "finance.read", // P&L, koszty stałe, raport marż
  "finance.write",
  "export",
  "export.finance",
  "import",
  "users.manage",
  "audit.read",
  "portal.use", // portal podwykonawcy
] as const;
export type Action = (typeof ACTIONS)[number];

/**
 * Uprawnienia per pracownik (przeniesione z gałęzi feature/uprawnienia starej aplikacji).
 * Admin ma wszystko niezależnie od listy, podwykonawca tylko portal; pracownik – to, co zaznaczy admin.
 */
export const PERMISSIONS = [
  { key: "orders.own", label: "Zlecenia – własne", desc: "Widzi i edytuje zlecenia, w których jest projektantem lub setterem; nowe zlecenia zakłada na siebie (jako projektant)" },
  { key: "orders.all", label: "Zlecenia – wszystkie", desc: "Widzi wszystkie zlecenia i przypisuje projektantów i setterów" },
  { key: "orders.finance", label: "Kwoty w zleceniach", desc: "Koszty, przychód, marża i faktury zleceń" },
  { key: "finance", label: "Finanse firmy", desc: "P&L, koszty stałe, raport marż, eksport finansów" },
  { key: "clients", label: "Klienci i leady", desc: "Baza klientów i leady" },
  { key: "stones", label: "Kamienie i zakupy", desc: "Magazyn kamieni, zakupy, sprzedaż kamieni" },
  { key: "products", label: "Biżuteria na sprzedaż", desc: "Produkty (SKU) i ceny" },
  { key: "appraisals", label: "Ekspertyzy", desc: "Wyceny i ekspertyzy" },
  { key: "service", label: "Serwis", desc: "Zlecenia serwisowe" },
  { key: "calculators", label: "Kalkulatory i kursy", desc: "Kalkulatory wycen, skup złota, podgląd kursów" },
  { key: "export", label: "Eksport danych", desc: "Eksport XLSX/CSV (bez finansów)" },
] as const;
export type Permission = (typeof PERMISSIONS)[number]["key"];
const KNOWN = new Set<string>(PERMISSIONS.map((p) => p.key));

/** Dostęp obecnych pracowników sprzed tej zmiany (nadawany w migracji) – wszystko poza finansami firmy. */
export const ALL_STAFF_PERMISSIONS: Permission[] = PERMISSIONS.map((p) => p.key).filter((k) => k !== "finance");
/** Nowy pracownik: tylko zlecenia, w których jest projektantem lub setterem. */
export const DEFAULT_STAFF_PERMISSIONS: Permission[] = ["orders.own"];

/** Akcja → uprawnienia, z których dowolne ją odblokowuje. Akcji spoza mapy pracownik nie dostaje (tylko admin). */
const GRANTS: Partial<Record<Action, Permission[]>> = {
  "orders.read": ["orders.own", "orders.all"],
  "orders.write": ["orders.own", "orders.all"],
  "orders.finance": ["orders.finance"],
  "finance.read": ["finance"],
  "finance.write": ["finance"],
  "export.finance": ["finance"],
  "clients.read": ["clients"],
  "clients.write": ["clients"],
  "stones.read": ["stones"],
  "stones.write": ["stones"],
  "products.read": ["products"],
  "products.write": ["products"],
  "appraisals.read": ["appraisals"],
  "appraisals.write": ["appraisals"],
  "service.read": ["service"],
  "service.write": ["service"],
  "calculators.use": ["calculators"],
  "rates.read": ["calculators"],
  export: ["export"],
};

/** Uprawnienia pracownika, z których dowolne odblokowuje akcję (pusta lista – akcja tylko dla admina). */
export function permissionsGranting(action: Action): Permission[] {
  return GRANTS[action] ?? [];
}

export interface Subject {
  role: Role;
  permissions?: readonly string[] | null;
}

export function can(user: Subject | null | undefined, action: Action): boolean {
  if (!user) return false;
  if (user.role === "admin") return action !== "portal.use";
  // Podwykonawca: wyłącznie portal (filtrowanie wierszy i pól w module portalu).
  if (user.role === "contractor") return action === "portal.use";
  const grants = GRANTS[action];
  return !!grants && grants.some((g) => user.permissions?.includes(g));
}

/** Dane klienta (nazwa, kontakt) przy zleceniach: tylko z dostępem do modułu „Klienci i leady”. */
export function seesClients(user: Subject | null | undefined): boolean {
  return can(user, "clients.read");
}

/** Moduły, które dają pulpit (zlecenia i eksport – nie: pracownik „tylko zlecenia” widzi wyłącznie zakładkę zleceń). */
export const DASHBOARD_PERMISSIONS: readonly Permission[] = ["clients", "stones", "products", "appraisals", "service", "calculators", "finance"];

/** Pulpit: admin oraz pracownik z dostępem do co najmniej jednego modułu poza zleceniami. */
export function seesDashboard(user: Subject | null | undefined): boolean {
  if (!user) return false;
  if (user.role === "admin") return true;
  return user.role === "staff" && DASHBOARD_PERMISSIONS.some((p) => user.permissions?.includes(p));
}

/** Czy widzi wszystkie zlecenia (a nie tylko te, w których jest projektantem lub setterem) i może ich przypisywać. */
export function seesAllOrders(user: Subject | null | undefined): boolean {
  if (!user) return false;
  return user.role === "admin" || (user.role === "staff" && !!user.permissions?.includes("orders.all"));
}

/** Lista uprawnień z formularza/bazy: tylko znane klucze, bez duplikatów, kolejność zachowana. */
export function parsePermissions(raw: unknown): Permission[] {
  const arr = typeof raw === "string" ? [raw] : Array.isArray(raw) ? raw : [];
  return [...new Set(arr.filter((p): p is Permission => typeof p === "string" && KNOWN.has(p)))];
}

export const ROLE_LABELS: Record<Role, string> = {
  admin: "Administrator",
  staff: "Pracownik",
  contractor: "Podwykonawca",
};

/** Eksport: oprócz „export” potrzebny dostęp do danych, które się eksportuje. */
const EXPORT_REQUIRES: Record<string, Action[]> = {
  klienci: ["export", "clients.read"],
  klient: ["export", "clients.read"],
  zlecenia: ["export", "orders.read"],
  zakupy: ["export", "stones.read"],
  kamienie: ["export", "stones.read"],
  produkty: ["export", "products.read"],
  pnl: ["export.finance"],
};

export function canExport(user: Subject | null | undefined, typ: string): boolean {
  const req = EXPORT_REQUIRES[typ];
  return !!req && req.every((a) => can(user, a));
}

export class ForbiddenError extends Error {
  constructor(action: string) {
    super(`Brak uprawnień: ${action}`);
  }
}
