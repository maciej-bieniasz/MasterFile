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

const STAFF_DENY = new Set<Action>([
  "rates.write",
  "margins.write",
  "settings.write",
  "finance.read",
  "finance.write",
  "export.finance",
  "import",
  "users.manage",
  "audit.read",
  "dictionaries.write",
  "portal.use",
]);

export function can(role: Role | null | undefined, action: Action): boolean {
  if (!role) return false;
  if (role === "admin") return action !== "portal.use";
  if (role === "staff") return !STAFF_DENY.has(action);
  // Podwykonawca: wyłącznie portal (filtrowanie wierszy i pól w module portalu).
  return action === "portal.use";
}

export const ROLE_LABELS: Record<Role, string> = {
  admin: "Administrator",
  staff: "Pracownik",
  contractor: "Podwykonawca",
};
