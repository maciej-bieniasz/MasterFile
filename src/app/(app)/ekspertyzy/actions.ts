"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import type { ActionResult } from "@/components/action-form";
import { APPRAISAL_FACTORS, type AppraisalFactor } from "@/domain/pricing";
import { todayIso } from "@/domain/workflow";
import { assertPermission } from "@/server/auth/dal";
import { formObject, optDate, optDecimal, optText, optUuid, parseForm, runAction } from "@/server/forms";
import { saveAppraisal } from "@/server/services";
import { seesClients } from "@/server/auth/policy";

const n = optDecimal.transform((v) => v ?? "0");
const schema = z.object({
  clientId: optUuid,
  appraisalDate: optDate,
  itemType: optText,
  description: optText,
  stonesDescription: optText,
  stonesUsd: n,
  gold585Grams: n,
  gold750Grams: n,
  platinum950Grams: n,
  labour: n,
  marginPct: optDecimal.transform((v) => v ?? "30"),
  finalValue: optDecimal,
  finalValueReason: optText,
  fee: optDecimal,
});

export async function saveAppraisalAction(id: string | null, _: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("appraisals.write");
    const p = parseForm(schema, fd);
    if ("error" in p) return p;
    const o = formObject(fd);
    const adjustments: Partial<Record<AppraisalFactor, string>> = {};
    for (const k of Object.keys(APPRAISAL_FACTORS) as AppraisalFactor[]) {
      const v = optDecimal.parse(o[`adj_${k}`]);
      if (v && v !== "0") adjustments[k] = v;
    }
    const d = p.data;
    const { db } = await getDb();
    const a = await saveAppraisal(
      db,
      user.id,
      id,
      {
        clientId: seesClients(user) ? d.clientId : undefined, // bez dostępu do klientów: bez zmiany
        appraisalDate: d.appraisalDate ?? todayIso(),
        itemType: d.itemType,
        description: d.description,
        inputs: {
          stonesUsd: d.stonesUsd,
          gold585Grams: d.gold585Grams,
          gold750Grams: d.gold750Grams,
          platinum950Grams: d.platinum950Grams,
          labour: d.labour,
          marginPct: d.marginPct,
          adjustments,
          stonesDescription: d.stonesDescription,
        },
        finalValue: d.finalValue,
        finalValueReason: d.finalValueReason,
        fee: d.fee,
      },
      { recalc: fd.get("recalc") === "1" },
    );
    revalidatePath("/ekspertyzy");
    if (!id) redirect(`/ekspertyzy/${a.id}`);
    revalidatePath(`/ekspertyzy/${id}`);
    return { ok: "Zapisano." };
  });
}
