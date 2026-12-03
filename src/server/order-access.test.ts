import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { eq } from "drizzle-orm";
import { createDb, type DbHandle } from "@/db/client";
import { seed } from "@/db/seed";
import { clients, orderStages, stones, users, workshopOrders } from "@/db/schema";
import { ForbiddenError, seesClients } from "./auth/policy";
import { assertOrderAccess, assertStageInOrder, assertValidOwner, hasOrderAccess, ordersOwnerFilter, resolveOwner } from "./order-access";
import { exportClientData, listClients } from "./clients";
import { getStone } from "./stones";
import { attachStoneToOrder } from "./orders";
import { getOrder, listOrders } from "./orders";
import { dec } from "@/domain/decimal";

let h: DbHandle;
type U = typeof users.$inferSelect;
let admin: U, all: U, own: U, other: U;
let mine: string, theirs: string, stageOfTheirs: string;

beforeAll(async () => {
  h = await createDb("pglite://memory");
  await h.migrate();
  await seed(h.db);
  [admin, all, own, other] = await h.db
    .insert(users)
    .values([
      { email: "a@test", role: "admin" },
      { email: "w@test", role: "staff", permissions: ["orders.all"] },
      { email: "o@test", role: "staff", permissions: ["orders.own"] },
      { email: "x@test", role: "staff", permissions: ["orders.own"] },
    ])
    .returning();
  [{ id: mine }, { id: theirs }] = await h.db
    .insert(workshopOrders)
    .values([
      { number: "PR-2026-9001", ownerId: own.id },
      { number: "PR-2026-9002", ownerId: other.id },
      { number: "PR-2026-9003", ownerId: null },
    ])
    .returning();
  [{ id: stageOfTheirs }] = await h.db.insert(orderStages).values({ orderId: theirs, stage: "design", seq: 1 }).returning();
}, 60_000);
afterAll(async () => h?.close());

describe("przypisanie: projektant albo setter", () => {
  it("setter ma dostęp do zlecenia jak projektant: lista, karta, eksport klienta; inny pracownik – nie", async () => {
    const [{ id: setOrder }] = await h.db.insert(workshopOrders).values({ number: "PR-2026-9101", ownerId: other.id, setterId: own.id }).returning();
    expect(await hasOrderAccess(h.db, own, setOrder)).toBe(true);
    expect(await hasOrderAccess(h.db, other, setOrder)).toBe(true);
    const [x] = await h.db.insert(users).values({ email: "obcy@test", role: "staff", permissions: ["orders.own"] }).returning();
    expect(await hasOrderAccess(h.db, x, setOrder)).toBe(false);
    const numbers = (await listOrders(h.db, { page: 1, owner: ordersOwnerFilter(own) })).rows.map((r) => r.o.number);
    expect(numbers).toContain("PR-2026-9101");
    expect(numbers).toContain("PR-2026-9001");
    expect(numbers).not.toContain("PR-2026-9002");
    const row = (await listOrders(h.db, { page: 1, owner: ordersOwnerFilter(own) })).rows.find((r) => r.o.number === "PR-2026-9101")!;
    expect([row.designerName, row.setterName]).toEqual([other.email, own.email]);
    await h.db.delete(workshopOrders).where(eq(workshopOrders.id, setOrder));
  });
});

describe("dostęp do zleceń", () => {
  it("filtr listy: „własne” → tylko jego, „wszystkie” i admin → bez filtra", async () => {
    expect(ordersOwnerFilter(own)).toBe(own.id);
    expect(ordersOwnerFilter(all)).toBeUndefined();
    expect(ordersOwnerFilter(admin)).toBeUndefined();
    const list = await listOrders(h.db, { page: 1, owner: ordersOwnerFilter(own) });
    expect(list.rows.map((r) => r.o.number)).toEqual(["PR-2026-9001"]);
    expect((await listOrders(h.db, { page: 1, owner: ordersOwnerFilter(all) })).rows).toHaveLength(3);
  });

  it("cudze zlecenie i zlecenie bez opiekuna: brak dostępu dla „własnych”", async () => {
    await expect(assertOrderAccess(h.db, own, mine)).resolves.toBeUndefined();
    await expect(assertOrderAccess(h.db, own, theirs)).rejects.toBeInstanceOf(ForbiddenError);
    const [noOwner] = await h.db.select().from(workshopOrders).where(eq(workshopOrders.number, "PR-2026-9003"));
    await expect(assertOrderAccess(h.db, own, noOwner.id)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(assertOrderAccess(h.db, all, theirs)).resolves.toBeUndefined();
    await expect(assertOrderAccess(h.db, admin, theirs)).resolves.toBeUndefined();
  });

  it("nieistniejące zlecenie → błąd, nie cichy sukces", async () => {
    await expect(assertOrderAccess(h.db, admin, "00000000-0000-4000-8000-000000000000")).rejects.toThrow(/Nie znaleziono/);
  });

  it("etap musi należeć do zlecenia (podmiana identyfikatora etapu)", async () => {
    await expect(assertStageInOrder(h.db, stageOfTheirs, theirs)).resolves.toBeUndefined();
    await expect(assertStageInOrder(h.db, stageOfTheirs, mine)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("opiekun nowego zlecenia: „własne” zawsze na siebie, „wszystkie” wybiera (albo brak)", () => {
    expect(resolveOwner(own, other.id)).toBe(own.id);
    expect(resolveOwner(own, null)).toBe(own.id);
    expect(resolveOwner(all, other.id)).toBe(other.id);
    expect(resolveOwner(all, null)).toBeNull();
    expect(resolveOwner(admin, undefined)).toBeUndefined(); // edycja bez pola – nie zmieniaj
  });

  it("opiekunem może być tylko aktywny pracownik lub admin (nie podwykonawca, nie nieistniejący)", async () => {
    const [c] = await h.db.insert(users).values({ email: "c@test", role: "contractor" }).returning();
    const [off] = await h.db.insert(users).values({ email: "off@test", role: "staff", active: false }).returning();
    await expect(assertValidOwner(h.db, own.id)).resolves.toBeUndefined();
    await expect(assertValidOwner(h.db, admin.id)).resolves.toBeUndefined();
    await expect(assertValidOwner(h.db, null)).resolves.toBeUndefined();
    await expect(assertValidOwner(h.db, c.id)).rejects.toThrow(/projektant/i);
    await expect(assertValidOwner(h.db, off.id)).rejects.toThrow(/projektant/i);
    await expect(assertValidOwner(h.db, "00000000-0000-4000-8000-000000000000")).rejects.toThrow(/projektant/i);
  });

  it("usunięte zlecenie traktowane jak nieistniejące; hasOrderAccess nie połyka innych błędów", async () => {
    const [d] = await h.db.insert(workshopOrders).values({ number: "PR-2026-9010", ownerId: own.id, deletedAt: new Date() }).returning();
    await expect(assertOrderAccess(h.db, admin, d.id)).rejects.toThrow(/Nie znaleziono/);
    expect(await hasOrderAccess(h.db, own, mine)).toBe(true);
    expect(await hasOrderAccess(h.db, own, theirs)).toBe(false);
    expect(await hasOrderAccess(h.db, admin, d.id)).toBe(false);
    await expect(hasOrderAccess(h.db, admin, "to-nie-uuid")).rejects.toThrow(); // błąd bazy, nie „brak dostępu”
  });

  it("eksport danych klienta dla „własnych” nie zawiera cudzych zleceń", async () => {
    const [c] = await h.db.insert(clients).values({ name: "Klient Wspólny", normalizedName: "klient wspolny" }).returning();
    await h.db.insert(workshopOrders).values([
      { number: "PR-2026-9020", clientId: c.id, ownerId: own.id },
      { number: "PR-2026-9021", clientId: c.id, ownerId: other.id },
    ]);
    const forOwn = await exportClientData(h.db, c.id, ordersOwnerFilter(own));
    expect(forOwn!.orders.map((o) => o.number)).toEqual(["PR-2026-9020"]);
    const forAll = await exportClientData(h.db, c.id, ordersOwnerFilter(all));
    expect(forAll!.orders).toHaveLength(2);
  });

  it("przypięcie kamienia: tylko wolny kamień; zajęty przez cudze zlecenie → błąd i brak zmian", async () => {
    const [free] = await h.db.insert(stones).values({ kind: "lab", costPln: "100" }).returning();
    const [taken] = await h.db.insert(stones).values({ kind: "lab", costPln: "200", orderId: theirs }).returning();
    await attachStoneToOrder(h.db, own.id, mine, free.id);
    expect((await h.db.select().from(stones).where(eq(stones.id, free.id)))[0].orderId).toBe(mine);
    await expect(attachStoneToOrder(h.db, own.id, mine, taken.id)).rejects.toThrow(/przypisany/);
    expect((await h.db.select().from(stones).where(eq(stones.id, taken.id)))[0].orderId).toBe(theirs);
  });

  it("lista klientów: liczba zleceń i przychód tylko z widocznych zleceń", async () => {
    const [c] = await h.db.insert(clients).values({ name: "Klient Licznik", normalizedName: "klient licznik" }).returning();
    await h.db.insert(workshopOrders).values([
      { number: "PR-2026-9030", clientId: c.id, ownerId: own.id, revenueNet: "100.00" },
      { number: "PR-2026-9031", clientId: c.id, ownerId: other.id, revenueNet: "900.00" },
    ]);
    const row = async (u: U) => (await listClients(h.db, { q: "Klient Licznik", page: 1, ordersOwner: ordersOwnerFilter(u) })).rows[0];
    expect(await row(own)).toMatchObject({ orders: 1 });
    expect(dec((await row(own)).revenue!).toFixed(2)).toBe("100.00");
    expect(await row(all)).toMatchObject({ orders: 2 });
    expect(dec((await row(all)).revenue!).toFixed(2)).toBe("1000.00");
  });

  it("karta kamienia: z cudzego zlecenia tylko numer, id i opiekun – bez kwot i notatek", async () => {
    const [s] = await h.db.insert(stones).values({ kind: "lab", costPln: "10", orderId: theirs }).returning();
    const data = await getStone(h.db, s.id);
    expect(Object.keys(data!.order!).sort()).toEqual(["id", "number", "ownerId", "setterId"]);
  });

  it("bez dostępu do klientów: lista zleceń bez nazwy klienta, a szukanie po nazwisku nic nie zwraca", async () => {
    const [c] = await h.db.insert(clients).values({ name: "Zofia Tajna", normalizedName: "zofia tajna" }).returning();
    await h.db.insert(workshopOrders).values({ number: "PR-2026-9040", clientId: c.id, ownerId: own.id });
    const visible = await listOrders(h.db, { q: "PR-2026-9040", owner: own.id, page: 1, showClient: true });
    expect(visible.rows[0].clientName).toBe("Zofia Tajna");
    // Domyślnie ukryte: zapomniana flaga nie może ujawnić klienta.
    const hidden = await listOrders(h.db, { q: "PR-2026-9040", owner: own.id, page: 1 });
    expect(hidden.rows).toHaveLength(1);
    expect(hidden.rows[0].clientName).toBeNull();
    expect((await listOrders(h.db, { q: "Tajna", owner: own.id, page: 1 })).total).toBe(0);
    expect((await listOrders(h.db, { q: "Tajna", owner: own.id, page: 1, showClient: true })).total).toBe(1);
    expect((await listOrders(h.db, { overdue: true, owner: own.id, page: 1 })).rows.every((r) => r.clientName === null)).toBe(true);
    const full = await getOrder(h.db, theirs, { client: false });
    expect(full!.client).toBeNull();
  });

  it("dane klienta w zleceniach: tylko z uprawnieniem „Klienci i leady”", () => {
    expect(seesClients({ role: "staff", permissions: ["orders.own"] })).toBe(false);
    expect(seesClients({ role: "staff", permissions: ["orders.all", "orders.finance"] })).toBe(false);
    expect(seesClients({ role: "staff", permissions: ["orders.own", "clients"] })).toBe(true);
    expect(seesClients({ role: "admin", permissions: [] })).toBe(true);
    expect(seesClients({ role: "contractor", permissions: ["clients"] })).toBe(false);
  });
});
