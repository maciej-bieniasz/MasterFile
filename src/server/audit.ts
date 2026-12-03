import "server-only";
import type { Db } from "@/db/client";
import { auditLog } from "@/db/schema";

type Row = Record<string, unknown> | null | undefined;

const IGNORED = new Set(["updatedAt", "createdAt"]);

const norm = (v: unknown) => (v instanceof Date ? v.toISOString() : v === undefined ? null : v);

/** Różnica pól: { pole: [stara, nowa] } (FR-121). */
export function diffRows(before: Row, after: Row): Record<string, [unknown, unknown]> {
  const out: Record<string, [unknown, unknown]> = {};
  const keys = new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]);
  for (const k of keys) {
    if (IGNORED.has(k)) continue;
    const a = norm(before?.[k]);
    const b = norm(after?.[k]);
    if (JSON.stringify(a) !== JSON.stringify(b)) out[k] = [a, b];
  }
  return out;
}

export async function audit(
  db: Db,
  input: {
    userId: string | null;
    entityType: string;
    entityId: string;
    action: "create" | "update" | "delete" | "status" | "login" | "import" | string;
    before?: Row;
    after?: Row;
    diff?: Record<string, unknown>;
  },
) {
  const diff = input.diff ?? diffRows(input.before, input.after);
  if (input.action === "update" && Object.keys(diff).length === 0) return;
  await db.insert(auditLog).values({
    userId: input.userId,
    entityType: input.entityType,
    entityId: input.entityId,
    action: input.action,
    diff,
  });
}
