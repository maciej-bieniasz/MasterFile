/**
 * Dane klienta (nazwa, kontakt, lista klientów) tylko dla osób z „Klienci i leady”:
 * funkcje serwera domyślnie ich nie zwracają i nie szukają po nich.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { and, eq } from "drizzle-orm";
import { createDb, type DbHandle } from "@/db/client";
import { seed } from "@/db/seed";
import { appraisals, auditLog, clients, goldBuybacks, products, quotes, serviceTickets, stoneSales, stones, users, workshopOrders } from "@/db/schema";
import { clientOptions } from "./clients";
import { orderFormOptions } from "./order-options";
import { marginReport } from "./finance";
import { getProduct, sellProduct } from "./products";
import { recentQuotes } from "./quotes";
import { getAppraisal, getTicket, listAppraisals, listBuybacks, listTickets, saveAppraisal, saveTicket } from "./services";
import { getStone, sellStone } from "./stones";
import { getOrder, listOrders } from "./orders";
import { persistSnapshot, setManualRate } from "./market/service";

let h: DbHandle;
let clientId: string, apId: string, ticketId: string, stoneId: string, productId: string;
const staffNoClients = { role: "staff" as const, permissions: ["orders.own", "service", "appraisals"] };
const staffWithClients = { role: "staff" as const, permissions: ["clients"] };

beforeAll(async () => {
  h = await createDb("pglite://memory");
  await h.migrate();
  await seed(h.db);
  const [u] = await h.db.insert(users).values({ email: "w@test", role: "staff" }).returning();
  [{ id: clientId }] = await h.db.insert(clients).values({ name: "Ukryta Klientka", normalizedName: "ukryta klientka", email: "k@example.com" }).returning();
  [{ id: apId }] = await h.db.insert(appraisals).values({ number: "EK-1", clientId, appraisalDate: "2026-01-02", description: "pierścionek", inputs: {}, result: {} }).returning();
  [{ id: ticketId }] = await h.db.insert(serviceTickets).values({ clientId, serviceType: "repair", item: "kolczyk" }).returning();
  [{ id: stoneId }] = await h.db.insert(stones).values({ kind: "lab", costPln: "10" }).returning();
  await h.db.insert(stoneSales).values({ stoneId, clientId, revenueNet: "100", saleDate: "2026-01-03" });
  [{ id: productId }] = await h.db.insert(products).values({ name: "Pierścionek", soldToClientId: clientId }).returning();
  await h.db.insert(goldBuybacks).values({ clientId, buybackDate: "2026-01-04", lines: [], fineGrams: "1", pricePerGram: "300", buyRatio: "0.9", totalPaid: "270" });
  for (const [kind, value] of [["FX_USD", "4.1"], ["FX_EUR", "4.3"], ["XAU_999_PLN_G", "500"]] as const) await setManualRate(h.db, { kind, date: "2026-01-01", value });
  const snap = await persistSnapshot(h.db);
  await h.db.insert(quotes).values({ kind: "ring", clientId, inputs: {}, result: {}, createdBy: u.id, snapshotId: snap.id });
  await h.db.insert(workshopOrders).values({ number: "PR-2026-0001", clientId, orderDate: "2026-01-05", purchaseType: "engagement", reviewStatus: "done", highPotential: true });
}, 60_000);
afterAll(async () => h?.close());

describe("dane klienta poza zleceniami", () => {
  it("lista klientów do wyboru tylko z uprawnieniem", async () => {
    expect(await clientOptions(h.db, staffNoClients)).toBeNull();
    expect((await clientOptions(h.db, staffWithClients))!.map((o) => o.label)).toEqual(["Ukryta Klientka (k@example.com)"]);
  });

  it("ekspertyzy: domyślnie bez klienta, bez szukania po nazwisku", async () => {
    expect((await listAppraisals(h.db, { page: 1 })).rows[0].client).toBeNull();
    expect((await listAppraisals(h.db, { q: "Ukryta", page: 1 })).total).toBe(0);
    expect((await listAppraisals(h.db, { q: "Ukryta", page: 1, showClient: true })).rows[0].client).toBe("Ukryta Klientka");
    expect((await getAppraisal(h.db, apId))!.client).toBeNull();
    expect((await getAppraisal(h.db, apId, { client: true }))!.client!.name).toBe("Ukryta Klientka");
  });

  it("serwis: domyślnie bez klienta, bez szukania po nazwisku", async () => {
    expect((await listTickets(h.db, { page: 1 })).rows[0].client).toBeNull();
    expect((await listTickets(h.db, { q: "Ukryta", page: 1 })).total).toBe(0);
    expect((await listTickets(h.db, { q: "Ukryta", page: 1, showClient: true })).total).toBe(1);
    expect((await getTicket(h.db, ticketId))!.client).toBeNull();
    expect((await getTicket(h.db, ticketId, { client: true }))!.client!.name).toBe("Ukryta Klientka");
  });

  it("skup, historia wycen, kamień, produkt, raport marż: domyślnie bez klienta", async () => {
    expect((await listBuybacks(h.db, 1)).rows[0].client).toBeNull();
    expect((await listBuybacks(h.db, 1, { showClient: true })).rows[0].client).toBe("Ukryta Klientka");
    expect((await recentQuotes(h.db, 10))[0].client).toBeNull();
    expect((await recentQuotes(h.db, 10, { showClient: true }))[0].client).toBe("Ukryta Klientka");
    expect((await getStone(h.db, stoneId))!.sales[0].client).toBeNull();
    expect((await getStone(h.db, stoneId, { client: true }))!.sales[0].client!.name).toBe("Ukryta Klientka");
    expect((await getProduct(h.db, productId))!.buyer).toBeNull();
    expect((await getProduct(h.db, productId, { client: true }))!.buyer!.name).toBe("Ukryta Klientka");
    expect((await marginReport(h.db, "2026-01-01", "2026-02-01")).orders[0].client).toBeNull();
    expect((await marginReport(h.db, "2026-01-01", "2026-02-01", { showClient: true })).orders[0].client).toBe("Ukryta Klientka");
  });

  it("zapis zgłoszenia bez pola klienta (osoba bez uprawnienia) nie kasuje klienta", async () => {
    const [u] = await h.db.select().from(users).limit(1);
    await saveTicket(h.db, u.id, ticketId, { clientId: undefined, serviceType: "repair", item: "kolczyk 2", priority: null, status: "todo", receivedAt: null, deadline: null, revenueNet: null, payout: null, notes: null });
    const [t] = await h.db.select().from(serviceTickets).where(eq(serviceTickets.id, ticketId));
    expect(t.clientId).toBe(clientId);
    expect(t.item).toBe("kolczyk 2");
  });

  it("zapis ekspertyzy bez pola klienta: przy tworzeniu null, przy edycji bez zmiany i bez wpisu clientId w historii", async () => {
    const [u] = await h.db.select().from(users).limit(1);
    const inputs = { stonesUsd: "100", gold585Grams: "0", gold750Grams: "0", platinum950Grams: "0", labour: "0", marginPct: "0", adjustments: {}, stonesDescription: null };
    const base = { appraisalDate: "2026-02-01", itemType: null, description: "nowa", inputs, finalValue: "100", finalValueReason: null, fee: null };
    const created = await saveAppraisal(h.db, u.id, null, { ...base, clientId: undefined });
    expect(created.clientId).toBeNull();
    await saveAppraisal(h.db, u.id, apId, { ...base, clientId: undefined, description: "zmieniona" });
    const [a] = await h.db.select().from(appraisals).where(eq(appraisals.id, apId));
    expect(a.clientId).toBe(clientId);
    expect(a.description).toBe("zmieniona");
    const [log] = await h.db.select().from(auditLog).where(and(eq(auditLog.entityId, apId), eq(auditLog.action, "update")));
    expect(JSON.stringify(log.diff ?? {})).not.toContain("clientId");
  });

  it("formularz zlecenia: lista klientów tylko z uprawnieniem", async () => {
    expect((await orderFormOptions(h.db, staffNoClients)).clients).toBeUndefined();
    expect((await orderFormOptions(h.db, { role: "admin" })).clients!.length).toBeGreaterThan(0);
  });
});

describe("zlecenia: profil klienta (typ zakupu, opinia, wysoki potencjał)", () => {
  it("domyślnie ukryty w liście i karcie, jawnie widoczny", async () => {
    const hidden = (await listOrders(h.db, { page: 1 })).rows[0].o;
    expect([hidden.purchaseType, hidden.reviewStatus, hidden.highPotential]).toEqual([null, null, null]);
    const shown = (await listOrders(h.db, { page: 1, showClient: true })).rows[0].o;
    expect([shown.purchaseType, shown.reviewStatus, shown.highPotential]).toEqual(["engagement", "done", true]);
    const id = shown.id;
    const card = (await getOrder(h.db, id))!.o;
    expect([card.purchaseType, card.reviewStatus, card.highPotential]).toEqual([null, null, null]);
    expect((await getOrder(h.db, id, { client: true }))!.o.purchaseType).toBe("engagement");
    // Wywołanie z pulpitu (zlecenia po terminie) bez showClient.
    for (const r of (await listOrders(h.db, { overdue: true, page: 1, pageSize: 500 })).rows) expect([r.o.purchaseType, r.o.reviewStatus, r.o.highPotential]).toEqual([null, null, null]);
  });

  it("formularz zlecenia: typ zakupu i opinia tylko z uprawnieniem", async () => {
    const no = await orderFormOptions(h.db, staffNoClients);
    expect([no.purchaseType, no.reviewStatus]).toEqual([undefined, undefined]);
    const yes = await orderFormOptions(h.db, staffWithClients);
    expect(yes.purchaseType!.length).toBeGreaterThan(0);
    expect(yes.reviewStatus!.length).toBeGreaterThan(0);
  });
});

describe("ponowna sprzedaż", () => {
  it("sprzedanego produktu nie da się sprzedać drugi raz (kupujący i data zostają)", async () => {
    const [u] = await h.db.select().from(users).limit(1);
    const [{ id }] = await h.db.insert(products).values({ name: "Do sprzedaży" }).returning();
    await sellProduct(h.db, u.id, id, { clientId, soldAt: "2026-03-01", salePriceGross: null });
    await expect(sellProduct(h.db, u.id, id, { clientId: null, soldAt: "2026-03-05", salePriceGross: null })).rejects.toThrow(/sprzedany/);
    const [p] = await h.db.select().from(products).where(eq(products.id, id));
    expect(p.soldToClientId).toBe(clientId);
    expect(p.soldAt).toBe("2026-03-01");
  });

  it("sprzedanego kamienia nie da się sprzedać drugi raz", async () => {
    const [u] = await h.db.select().from(users).limit(1);
    const [{ id }] = await h.db.insert(stones).values({ kind: "lab", costPln: "10" }).returning();
    const sale = { clientId: null, saleDate: "2026-03-01", revenueNet: "50", vatRate: "0.23", settlementCode: null, invoiceNo: null };
    await sellStone(h.db, u.id, id, sale);
    await expect(sellStone(h.db, u.id, id, sale)).rejects.toThrow(/sprzedany/);
    expect(await h.db.select().from(stoneSales).where(eq(stoneSales.stoneId, id))).toHaveLength(1);
  });
});
