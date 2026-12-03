export type StageStatus = "todo" | "in_progress" | "done" | "blocked" | "skipped";
export type OrderStatus = "todo" | "in_production" | "to_ship" | "done" | "on_hold" | "cancelled";

/** Statusy ustawiane ręcznie, których etapy nie nadpisują. */
const MANUAL: OrderStatus[] = ["on_hold", "cancelled"];

/**
 * Status zlecenia wynikający z etapów (FR-42):
 * - wszystkie etapy zakończone (done/skipped) → „zrealizowane”,
 * - zakończone wszystko poza etapem wysyłki → „do wysłania”,
 * - cokolwiek rozpoczęte → „w produkcji”,
 * - nic nie rozpoczęte → „do zrobienia”.
 */
export function deriveOrderStatus(
  current: OrderStatus,
  stages: { stage: string; status: StageStatus }[],
  shippingStage = "shipping",
): OrderStatus {
  if (MANUAL.includes(current)) return current;
  const active = stages.filter((s) => s.status !== "skipped");
  if (active.length === 0) return current === "done" ? "done" : "todo";
  const finished = (s: { status: StageStatus }) => s.status === "done";
  if (active.every(finished)) return "done";
  const beforeShipping = active.filter((s) => s.stage !== shippingStage);
  if (beforeShipping.length > 0 && beforeShipping.every(finished)) return "to_ship";
  if (active.some((s) => s.status !== "todo")) return "in_production";
  return "todo";
}

/** Bieżący etap: pierwszy niezakończony (wg kolejności). */
export function currentStage<T extends { status: StageStatus; seq: number }>(stages: T[]): T | null {
  return [...stages].sort((a, b) => a.seq - b.seq).find((s) => s.status !== "done" && s.status !== "skipped") ?? null;
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function todayIso(): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Warsaw" }).format(new Date());
}

export function orderNumber(year: number, seq: number): string {
  return `PR-${year}-${String(seq).padStart(4, "0")}`;
}
