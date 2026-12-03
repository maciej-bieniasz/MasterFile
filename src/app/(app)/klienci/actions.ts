"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import type { ActionResult } from "@/components/action-form";
import { assertPermission } from "@/server/auth/dal";
import { anonymizeClient, createClient, findDuplicates, updateClient } from "@/server/clients";
import { checkbox, optText, parseForm, reqText, runAction } from "@/server/forms";

const schema = z.object({
  type: z.enum(["b2c", "b2b"]),
  name: reqText("Nazwa"),
  email: optText.refine((v) => v === null || z.email().safeParse(v).success, "Niepoprawny e-mail"),
  phone: optText,
  taxId: optText,
  source: optText,
  marketingConsent: checkbox,
  notes: optText,
  ignoreDuplicates: checkbox,
});

export async function saveClientAction(id: string | null, _: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("clients.write");
    const p = parseForm(schema, fd);
    if ("error" in p) return { error: p.error };
    const { ignoreDuplicates, ...input } = p.data;
    const { db } = await getDb();
    if (!ignoreDuplicates) {
      const dups = await findDuplicates(db, input, id ?? undefined);
      if (dups.length) {
        return {
          error: `Możliwy duplikat: ${dups.map((d) => d.name).join(", ")}. Sprawdź listę klientów albo zaznacz „Zapisz mimo podobnych klientów”.`,
        };
      }
    }
    const c = id ? await updateClient(db, user.id, id, input) : await createClient(db, user.id, input);
    revalidatePath("/klienci");
    if (!id) redirect(`/klienci/${c.id}`);
    return { ok: "Zapisano." };
  });
}

export async function anonymizeClientAction(id: string, _: ActionResult): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("users.manage");
    const { db } = await getDb();
    await anonymizeClient(db, user.id, id);
    revalidatePath(`/klienci/${id}`);
    return { ok: "Dane osobowe klienta zostały usunięte. Powiązania finansowe zachowano." };
  });
}
