"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import type { ActionResult } from "@/components/action-form";
import { assertPermission } from "@/server/auth/dal";
import { checkbox, optDate, optDecimal, optText, optUuid, parseForm, reqDecimal, reqText, runAction } from "@/server/forms";
import { addProductCost, createProduct, removeProductCost, repriceProducts, sellProduct, updateProduct } from "@/server/products";
import { seesClients } from "@/server/auth/policy";

const schema = z.object({
  name: reqText("Nazwa"),
  sku: optText,
  marketingName: optText,
  productType: optText,
  collection: optText,
  priceTier: optText,
  goldColor: optText,
  size: optText,
  gold585Grams: optDecimal,
  gold750Grams: optDecimal,
  onWebsite: checkbox,
  link: optText,
  link360: optText,
  status: z.enum(["in_stock", "reserved", "sold"]),
  salePriceGross: optDecimal,
  targetMarginMultiplier: optDecimal,
});

export async function saveProductAction(id: string | null, _: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("products.write");
    const p = parseForm(schema, fd);
    if ("error" in p) return p;
    const { link, link360, ...rest } = p.data;
    const links = [
      ...(link ? [{ label: "Strona", url: link }] : []),
      ...(link360 ? [{ label: "Video 360", url: link360 }] : []),
    ];
    const { db } = await getDb();
    if (id) {
      await updateProduct(db, user.id, id, { ...rest, links });
      revalidatePath(`/produkty/${id}`);
      return { ok: "Zapisano." };
    }
    const created = await createProduct(db, user.id, { ...rest, links });
    revalidatePath("/produkty");
    redirect(`/produkty/${created.id}`);
  });
}

const costSchema = z.object({
  type: z.enum(["main_stone", "side_stones", "design", "casting", "finishing", "warranty", "other"]),
  description: optText,
  amount: reqDecimal("Kwota"),
});

export async function addProductCostAction(id: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("products.write");
    const p = parseForm(costSchema, fd);
    if ("error" in p) return p;
    const { db } = await getDb();
    await addProductCost(db, user.id, id, { type: p.data.type, description: p.data.description, amountNet: p.data.amount });
    revalidatePath(`/produkty/${id}`);
    return { ok: "Dodano koszt." };
  });
}

export async function removeProductCostAction(id: string, lineId: string) {
  const user = await assertPermission("products.write");
  const { db } = await getDb();
  await removeProductCost(db, user.id, id, lineId);
  revalidatePath(`/produkty/${id}`);
}

const saleSchema = z.object({ clientId: optUuid, soldAt: optDate, salePriceGross: optDecimal });

export async function sellProductAction(id: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("products.write");
    const p = parseForm(saleSchema, fd);
    if ("error" in p) return p;
    const { db } = await getDb();
    await sellProduct(db, user.id, id, { ...p.data, clientId: seesClients(user) ? p.data.clientId : null });
    revalidatePath(`/produkty/${id}`);
    return { ok: "Oznaczono jako sprzedane." };
  });
}

export async function repriceAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("products.write");
    const { db } = await getDb();
    const r = await repriceProducts(db, user.id, { apply: true, updatePrices: fd.get("updatePrices") === "on" });
    revalidatePath("/produkty");
    return { ok: `Przeliczono ${r.length} produktów na bieżącą cenę złota.` };
  });
}
