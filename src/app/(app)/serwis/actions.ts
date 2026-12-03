"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import type { ActionResult } from "@/components/action-form";
import { todayIso } from "@/domain/workflow";
import { assertPermission } from "@/server/auth/dal";
import { optDate, optDecimal, optText, optUuid, parseForm, reqText, runAction } from "@/server/forms";
import { convertLead, saveLead, saveTicket } from "@/server/services";
import { netFromGross } from "@/domain/decimal";
import { seesClients } from "@/server/auth/policy";

const ticketSchema = z.object({
  clientId: optUuid,
  serviceType: reqText("Typ usługi"),
  item: optText,
  priority: optText,
  status: z.enum(["todo", "in_progress", "done", "on_hold", "cancelled"]),
  receivedAt: optDate,
  deadline: optDate,
  revenueNet: optDecimal,
  revenueGross: optDecimal,
  payout: optDecimal,
  notes: optText,
});

export async function saveTicketAction(id: string | null, _: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("service.write");
    const p = parseForm(ticketSchema, fd);
    if ("error" in p) return p;
    const { revenueGross, ...d } = p.data;
    // Arkusz `zlecenia`: przychód wpisywany brutto, netto = brutto / 1,23.
    const revenueNet = d.revenueNet ?? netFromGross(revenueGross, "0.23");
    const { db } = await getDb();
    // Bez dostępu do klientów pole „Klient” jest ukryte: nie zmieniamy klienta (undefined = bez zmiany / brak).
    const t = await saveTicket(db, user.id, id, { ...d, clientId: seesClients(user) ? d.clientId : undefined, revenueNet, receivedAt: d.receivedAt ?? todayIso() });
    revalidatePath("/serwis");
    if (!id) redirect(`/serwis/${t.id}`);
    revalidatePath(`/serwis/${id}`);
    return { ok: "Zapisano." };
  });
}

const leadSchema = z.object({
  name: reqText("Imię / nazwa"),
  phone: optText,
  email: optText,
  channel: optText,
  need: optText,
  status: z.enum(["new", "contacted", "quoted", "won", "lost"]),
  notes: optText,
});

export async function saveLeadAction(id: string | null, _: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("clients.write");
    const p = parseForm(leadSchema, fd);
    if ("error" in p) return p;
    const { db } = await getDb();
    await saveLead(db, user.id, id, p.data);
    revalidatePath("/leady");
    if (id) revalidatePath(`/leady/${id}`);
    return { ok: id ? "Zapisano." : `Dodano lead „${p.data.name}”.` };
  });
}

export async function convertLeadAction(id: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("clients.write");
    const { db } = await getDb();
    const clientId = await convertLead(db, user.id, id);
    revalidatePath(`/leady/${id}`);
    redirect(fd.get("then") === "order" ? `/zlecenia/nowe?klient=${clientId}` : `/klienci/${clientId}`);
  });
}
