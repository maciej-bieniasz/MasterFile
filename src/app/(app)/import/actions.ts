"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { assertPermission } from "@/server/auth/dal";
import { runAction } from "@/server/forms";
import type { ImportSummary } from "@/server/import/parse";
import { runImport } from "@/server/import/commit";

export type ImportState = {
  error?: string;
  ok?: string;
  mode?: "dry_run" | "commit";
  summary?: ImportSummary;
  created?: Record<string, number>;
};

export async function importAction(_: ImportState, fd: FormData): Promise<ImportState> {
  return runAction(async () => {
    const user = await assertPermission("import");
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) return { error: "Wybierz plik .xlsx." };
    if (!file.name.toLowerCase().endsWith(".xlsx")) return { error: "Obsługiwany jest tylko eksport .xlsx (Plik → Pobierz → Microsoft Excel)." };
    const mode = fd.get("mode") === "commit" ? "commit" : "dry_run";
    const year = Number(fd.get("year")) || undefined;
    const { db } = await getDb();
    const res = await runImport(db, { name: file.name, data: Buffer.from(await file.arrayBuffer()) }, { mode, userId: user.id, year });
    if (mode === "commit") revalidatePath("/", "layout");
    if (res.error) return { error: res.error, mode, summary: res.summary };
    return { ok: mode === "commit" ? "Dane zapisane." : "Próba zakończona – nic nie zapisano.", mode, summary: res.summary, created: res.created };
  }) as Promise<ImportState>;
}
