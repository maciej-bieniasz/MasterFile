import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { auditLog, users } from "@/db/schema";
import { Card } from "./ui";

export const ACTION_LABELS: Record<string, string> = {
  create: "utworzenie",
  update: "zmiana",
  delete: "usunięcie",
  status: "status",
  stage: "etap",
  cost_add: "dodany koszt",
  cost_remove: "usunięty koszt",
  weights: "masy",
  stone_attach: "przypięty kamień",
  stone_detach: "odpięty kamień",
  snapshot: "przeliczenie kursów",
  file_add: "dodany plik",
  file_remove: "usunięty plik",
  login: "logowanie",
  anonymize: "anonimizacja",
  sale: "sprzedaż",
  import: "import",
  price: "zmiana ceny",
};

export function formatDiff(diff: unknown): string {
  if (!diff || typeof diff !== "object") return "";
  return Object.entries(diff as Record<string, unknown>)
    .filter(([k]) => !["updatedAt", "createdAt", "normalizedName"].includes(k))
    .slice(0, 8)
    .map(([k, v]) => {
      if (Array.isArray(v) && v.length === 2) return `${k}: ${short(v[0])} → ${short(v[1])}`;
      return `${k}: ${short(v)}`;
    })
    .join("; ");
}

const short = (v: unknown) => {
  const s = v === null || v === undefined ? "–" : typeof v === "object" ? JSON.stringify(v) : String(v);
  return s.length > 60 ? `${s.slice(0, 57)}…` : s;
};

export async function AuditTrail({ entityType, entityId, limit = 30 }: { entityType: string; entityId: string; limit?: number }) {
  const { db } = await getDb();
  const rows = await db
    .select({ a: auditLog, who: users.email })
    .from(auditLog)
    .leftJoin(users, eq(users.id, auditLog.userId))
    .where(and(eq(auditLog.entityType, entityType), eq(auditLog.entityId, entityId)))
    .orderBy(desc(auditLog.at))
    .limit(limit);
  return (
    <Card title="Historia zmian">
      <ul className="space-y-1.5 text-xs">
        {rows.map((r) => (
          <li key={r.a.id}>
            <span className="text-stone-500">{r.a.at.toLocaleString("pl-PL", { timeZone: "Europe/Warsaw" })}</span> · {r.who ?? "system"} ·{" "}
            <span className="font-medium">{ACTION_LABELS[r.a.action] ?? r.a.action}</span>
            {r.a.diff ? <div className="break-words text-stone-600">{formatDiff(r.a.diff)}</div> : null}
          </li>
        ))}
        {rows.length === 0 && <li className="text-stone-500">Brak wpisów.</li>}
      </ul>
    </Card>
  );
}
