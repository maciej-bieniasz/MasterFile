import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
vi.mock("server-only", () => ({}));

import { createDb, type DbHandle } from "@/db/client";
import { seed } from "@/db/seed";
import { orderStages, stones, users, workshopOrders } from "@/db/schema";
import { createClient, findDuplicates } from "./clients";
import { setManualRate } from "./market/service";
import { addCostLine, createOrder, getOrder, recalcOrder, updateStage } from "./orders";
import { addStoneToPurchase, createPurchase, sellStone } from "./stones";
import { createRuleSet, createUser, setStaffPermissions, updateUser } from "./admin";
import { homePath, visibleNav } from "./nav";
import { auditLog, marginRuleSets } from "@/db/schema";

let h: DbHandle;
let userId: string;

const baseOrder = {
  clientId: null,
  orderDate: "2026-12-01",
  deadline: null,
  priority: null,
  purchaseType: null,
  highPotential: false,
  alloy: 585,
  goldColor: null,
  designDescription: "Pierścionek testowy",
  spec: {},
  mainStoneDescription: null,
  mainStoneCarat: "1",
  sideStonesDescription: null,
  sideStonesCarat: "0.2",
  certificate: null,
  clientSuppliedMetal: false,
  revenueNet: "10000",
  vatRate: "0.23",
  invoices: [],
  completedAt: null,
  reviewStatus: null,
  driveUrl: null,
  internalNotes: null,
};

const stone = {
  kind: "natural" as const,
  shape: "Round",
  carat: "1",
  pieces: 1,
  color: "G",
  clarity: "VS1",
  cut: null,
  polish: null,
  symmetry: null,
  fluorescence: null,
  measurements: null,
  lab: "GIA",
  certificateNo: "gia 1234567890",
  description: "Round 1.00ct G VS1",
  purpose: "sale" as const,
  location: "safe" as const,
  clientOwned: false,
};

beforeAll(async () => {
  h = await createDb("pglite://memory");
  await h.migrate();
  await seed(h.db);
  [{ id: userId }] = await h.db.insert(users).values({ email: "t@test", role: "admin" }).returning();
  for (const [kind, value] of [
    ["FX_USD", "4"],
    ["FX_EUR", "4.3"],
    ["XAU_999_PLN_G", "500"],
  ] as const) {
    await setManualRate(h.db, { kind, date: "2026-12-01", value, userId });
  }
});
afterAll(() => h.close());

describe("klienci", () => {
  it("wykrywa duplikat po znormalizowanej nazwie i telefonie", async () => {
    await createClient(h.db, userId, {
      type: "b2c",
      name: "Łucja Żak",
      email: null,
      phone: "+48 600 100 200",
      taxId: null,
      source: null,
      marketingConsent: false,
      notes: null,
    });
    expect(await findDuplicates(h.db, { name: "lucja zak", email: null, phone: null })).toHaveLength(1);
    expect(await findDuplicates(h.db, { name: "Inna", email: null, phone: "600-100-200" })).toHaveLength(1);
    expect(await findDuplicates(h.db, { name: "Inna", email: null, phone: null })).toHaveLength(0);
  });
});

describe("zakupy, kamienie i zlecenia", () => {
  it("zakup: koszt PLN = (cena + wysyłka) × kurs, certyfikat znormalizowany", async () => {
    const p = await createPurchase(
      h.db,
      userId,
      {
        supplierId: null,
        supplierOrderNo: "A-1",
        purchaseDate: "2026-12-01",
        currency: "USD",
        price: "1000",
        shippingFee: "14.99",
        fxRate: "4",
        fxSource: "manual",
        paymentStatus: "to_pay",
        paymentAccount: null,
        deliveryStatus: null,
        settlementCode: null,
        documents: [],
        notes: null,
      },
      stone,
    );
    expect(p.costPln).toBe("4059.96");
    const [s] = await h.db.select().from(stones).where(eq(stones.purchaseId, p.id));
    expect(s.certificateNo).toBe("GIA 1234567890");
    expect(s.costPln).toBe("4059.96");

    // Drugi kamień → koszt rozdzielony proporcjonalnie do masy (1 ct : 0,5 ct).
    await addStoneToPurchase(h.db, userId, p.id, { ...stone, carat: "0.5", certificateNo: null, description: "Oval 0.5" });
    const list = await h.db.select().from(stones).where(eq(stones.purchaseId, p.id));
    const costs = list.map((x) => x.costPln).sort();
    expect(costs).toEqual(["1353.32", "2706.64"]);
  });

  it("rozdział kosztu: suma = koszt zakupu, żaden kamień nie dostaje ujemnego grosza", async () => {
    const p = await createPurchase(
      h.db,
      userId,
      { supplierId: null, supplierOrderNo: "A-2", purchaseDate: "2026-12-01", currency: "PLN", price: "100.01", shippingFee: "0", fxRate: "1", fxSource: "manual", paymentStatus: "to_pay", paymentAccount: null, deliveryStatus: null, settlementCode: null, documents: [], notes: null },
      { ...stone, certificateNo: null },
    );
    await addStoneToPurchase(h.db, userId, p.id, { ...stone, certificateNo: null, description: "drugi 1 ct" });
    await addStoneToPurchase(h.db, userId, p.id, { ...stone, carat: null, certificateNo: null, description: "bez masy" });
    const costs = (await h.db.select().from(stones).where(eq(stones.purchaseId, p.id))).map((x) => x.costPln!);
    expect(costs.every((c) => !c.startsWith("-"))).toBe(true);
    expect(costs.reduce((a, c) => a + Math.round(Number(c) * 100), 0)).toBe(10001); // grosze (liczby całkowite)
  });

  it("zlecenie: koszt metalu z migawki, kamień z magazynu jako koszt, GP i GM%", async () => {
    const o = await createOrder(h.db, userId, baseOrder);
    expect(o.number).toBe("PR-2026-0001");
    expect(o.deadline).toBe("2027-01-05");
    await h.db.update(workshopOrders).set({ castingGrams: "4" }).where(eq(workshopOrders.id, o.id));
    const [s] = await h.db.select().from(stones).where(eq(stones.certificateNo, "GIA 1234567890"));
    await h.db.update(stones).set({ orderId: o.id }).where(eq(stones.id, s.id));
    await addCostLine(h.db, userId, o.id, { type: "setting", description: "oprawa", amountNet: "300", currency: "PLN", fxRate: null, contractorId: null });
    const after = await recalcOrder(h.db, o.id);
    // metal: 4 g × 500 × 585/1000 = 1170; kamień 2706.64; oprawa 300
    expect(after.metalCost).toBe("1170.00");
    expect(after.totalCostNet).toBe("4176.64");
    expect(after.grossProfit).toBe("5823.36");
    expect(Number(after.grossMargin)).toBeCloseTo(0.582336, 6);
    const detail = await getOrder(h.db, o.id);
    expect(detail!.costLines.filter((l) => l.auto)).toHaveLength(1);
  });

  it("etapy: rozpoczęcie → w produkcji, wszystko poza wysyłką → do wysłania", async () => {
    const o = await createOrder(h.db, userId, { ...baseOrder, revenueNet: null }, { stages: ["design", "casting", "shipping"] });
    const st = await h.db.select().from(orderStages).where(eq(orderStages.orderId, o.id));
    const by = (code: string) => st.find((x) => x.stage === code)!.id;
    await updateStage(h.db, userId, by("design"), { status: "in_progress" });
    expect((await getOrder(h.db, o.id))!.o.status).toBe("in_production");
    await updateStage(h.db, userId, by("design"), { status: "done" });
    await updateStage(h.db, userId, by("casting"), { status: "done" });
    expect((await getOrder(h.db, o.id))!.o.status).toBe("to_ship");
    await updateStage(h.db, userId, by("shipping"), { status: "done" });
    const done = (await getOrder(h.db, o.id))!.o;
    expect(done.status).toBe("done");
    expect(done.completedAt).not.toBeNull();
  });

  it("sprzedaż kamienia: zysk = przychód − koszt, kamień oznaczony jako sprzedany", async () => {
    const [s] = await h.db.select().from(stones).where(eq(stones.description, "Oval 0.5"));
    const sale = await sellStone(h.db, userId, s.id, {
      clientId: null,
      saleDate: "2026-12-02",
      revenueNet: "2000",
      vatRate: "0.23",
      settlementCode: null,
      invoiceNo: "FV 1/12/2026",
    });
    expect(sale.profit).toBe("646.68");
    const [after] = await h.db.select().from(stones).where(eq(stones.id, s.id));
    expect(after.location).toBe("sold");
  });
});

describe("portal podwykonawcy", () => {
  it("widzi tylko zlecenia ze swoim etapem i wyłącznie pola techniczne", async () => {
    const { contractors } = await import("@/db/schema");
    const { portalOrder, portalStages, contractorUpdateStage } = await import("./portal");
    const [c1] = await h.db.insert(contractors).values({ name: "Oprawiacz A" }).returning();
    const [c2] = await h.db.insert(contractors).values({ name: "Odlewnia B" }).returning();
    const o = await createOrder(h.db, userId, { ...baseOrder, internalNotes: "tajne" }, { stages: ["setting"] });
    const [st] = await h.db.select().from(orderStages).where(eq(orderStages.orderId, o.id));
    await updateStage(h.db, userId, st.id, { contractorId: c1.id });

    expect(await portalOrder(h.db, c2.id, o.id)).toBeNull();
    const view = await portalOrder(h.db, c1.id, o.id);
    expect(view).not.toBeNull();
    for (const k of ["clientId", "revenueNet", "totalCostNet", "grossProfit", "internalNotes", "invoices", "metalCost"]) {
      expect(view!.o).not.toHaveProperty(k);
    }
    expect(await portalStages(h.db, c2.id)).toHaveLength(0);
    await expect(contractorUpdateStage(h.db, userId, c2.id, st.id, "done", null)).rejects.toThrow();
    await contractorUpdateStage(h.db, userId, c1.id, st.id, "done", "gotowe");
    expect((await getOrder(h.db, o.id))!.o.status).toBe("done");
  });
});

describe("reguły marży", () => {
  it("niepoprawna reguła (mnożnik 0) nie zostawia pustej wersji", async () => {
    const before = (await h.db.select().from(marginRuleSets)).length;
    await expect(
      createRuleSet(h.db, userId, { version: "test-zly", validFrom: "2026-12-02", note: null, rules: [{ category: "lab", caratFrom: null, caratTo: null, multiplier: "0" }] } as Parameters<typeof createRuleSet>[2]),
    ).rejects.toThrow();
    expect(await h.db.select().from(marginRuleSets)).toHaveLength(before);
  });
});

describe("dostępy pracowników (macierz)", () => {
  it("zapis: tylko znane klucze, historia tylko przy zmianie; konto spoza pracowników – błąd i nic się nie zapisuje", async () => {
    const a = await createUser(h.db, userId, { email: "d1@test", name: null, role: "staff", contractorId: null });
    const b = await createUser(h.db, userId, { email: "d2@test", name: null, role: "staff", contractorId: null, permissions: ["orders.own", "stones"] });
    const adm = await createUser(h.db, userId, { email: "d3@test", name: null, role: "admin", contractorId: null });
    const logs = async (id: string) => (await h.db.select().from(auditLog).where(eq(auditLog.entityId, id))).length;
    const [la, lb] = [await logs(a.id), await logs(b.id)];
    expect(await setStaffPermissions(h.db, userId, [
      { userId: a.id, permissions: ["orders.own", "clients", "root", "clients"] },
      { userId: b.id, permissions: ["orders.own", "stones"] },
    ])).toBe(1);
    const get = async (id: string) => (await h.db.select().from(users).where(eq(users.id, id)))[0].permissions;
    expect(await get(a.id)).toEqual(["orders.own", "clients"]);
    expect(await get(b.id)).toEqual(["orders.own", "stones"]);
    expect([await logs(a.id), await logs(b.id)]).toEqual([la + 1, lb]);
    await expect(setStaffPermissions(h.db, userId, [{ userId: a.id, permissions: ["finance"] }, { userId: adm.id, permissions: ["finance"] }])).rejects.toThrow(/pracownik/);
    expect(await get(a.id)).toEqual(["orders.own", "clients"]);
  });
});

describe("uprawnienia użytkowników", () => {
  it("nowy pracownik bez wskazania: tylko własne zlecenia; podwykonawca i admin: pusta lista", async () => {
    const s = await createUser(h.db, userId, { email: "nowy@test", name: null, role: "staff", contractorId: null });
    expect(s.permissions).toEqual(["orders.own"]);
    const a = await createUser(h.db, userId, { email: "adm@test", name: null, role: "admin", contractorId: null, permissions: ["finance"] });
    expect(a.permissions).toEqual([]);
  });

  it("każde nowe konto pracownika (formularz admina, logowanie Google, konto lokalne) – w menu tylko Zlecenia pracowni, bez pulpitu", async () => {
    const fromForm = await createUser(h.db, userId, { email: "menu@test", name: null, role: "staff", contractorId: null });
    // Logowanie Google i konta lokalne zakładają pracownika samym insertem – domyślna wartość kolumny.
    const [fromInsert] = await h.db.insert(users).values({ email: "google@test", role: "staff" }).returning();
    for (const u of [fromForm, fromInsert]) {
      expect(visibleNav(u)).toEqual([{ label: "Sprzedaż i produkcja", items: [{ href: "/zlecenia", label: "Zlecenia pracowni" }] }]);
      expect(homePath(u)).toBe("/zlecenia");
    }
  });

  it("zapis uprawnień: tylko znane klucze; zmiana roli na admina czyści listę", async () => {
    const s = await createUser(h.db, userId, { email: "p2@test", name: null, role: "staff", contractorId: null, permissions: ["orders.all", "finance"] });
    expect(s.permissions).toEqual(["orders.all", "finance"]);
    const u1 = await updateUser(h.db, userId, s.id, { name: null, role: "staff", contractorId: null, active: true, permissions: ["clients", "root" as never] });
    expect(u1.permissions).toEqual(["clients"]);
    const u2 = await updateUser(h.db, userId, s.id, { name: null, role: "admin", contractorId: null, active: true, permissions: ["clients"] });
    expect(u2.permissions).toEqual([]);
  });
});
