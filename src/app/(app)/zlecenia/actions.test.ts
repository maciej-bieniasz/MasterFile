import { beforeAll, describe, expect, it, vi } from "vitest";
import type { users as usersTable } from "@/db/schema";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { digest: `NEXT_REDIRECT;${url}` });
  }),
}));
vi.mock("server-only", () => ({}));

/** Zalogowany użytkownik podmieniany w testach; assertPermission sprawdza prawdziwą politykę. */
const session: { user: typeof usersTable.$inferSelect | null } = { user: null };
vi.mock("@/server/auth/dal", async () => {
  const policy = await import("@/server/auth/policy");
  return {
    ForbiddenError: policy.ForbiddenError,
    assertPermission: vi.fn(async (action: Parameters<typeof policy.can>[1]) => {
      if (!session.user || !policy.can(session.user, action)) throw new policy.ForbiddenError(action);
      return session.user;
    }),
  };
});
process.env.DATABASE_URL = "pglite://memory";

const { desc, eq } = await import("drizzle-orm");
const { getDb } = await import("@/db/client");
const { seed } = await import("@/db/seed");
const { costLines, orderStages, stones, users, workshopOrders } = await import("@/db/schema");
const a = await import("./actions");

type Db = Awaited<ReturnType<typeof getDb>>["db"];
type U = typeof usersTable.$inferSelect;
let db: Db;
let admin: U, own: U, other: U, blocked: U;
let mine: string, theirs: string, stageMine: string, stageTheirs: string, lineTheirs: string, stoneTheirs: string;

function form(values: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, v);
  return f;
}

/** Wszystko, co składa się na zlecenie – do porównania „przed/po”. */
async function snapshot(orderId: string) {
  const [o] = await db.select().from(workshopOrders).where(eq(workshopOrders.id, orderId));
  return {
    o,
    stages: await db.select().from(orderStages).where(eq(orderStages.orderId, orderId)),
    lines: await db.select().from(costLines).where(eq(costLines.ownerId, orderId)),
    stones: await db.select().from(stones).where(eq(stones.orderId, orderId)),
  };
}

beforeAll(async () => {
  const h = await getDb();
  db = h.db;
  await h.migrate();
  await seed(db);
  [admin, own, other, blocked] = await db
    .insert(users)
    .values([
      { email: "adm@test", role: "admin" },
      { email: "own@test", role: "staff", permissions: ["orders.own", "orders.finance"] },
      { email: "other@test", role: "staff", permissions: ["orders.own"] },
      { email: "blocked@test", role: "staff", permissions: ["orders.own"], active: false },
    ])
    .returning();
  [{ id: mine }, { id: theirs }] = await db
    .insert(workshopOrders)
    .values([
      { number: "PR-2026-8001", ownerId: own.id },
      { number: "PR-2026-8002", ownerId: other.id },
    ])
    .returning();
  [{ id: stageMine }, { id: stageTheirs }] = await db
    .insert(orderStages)
    .values([
      { orderId: mine, stage: "design", seq: 1 },
      { orderId: theirs, stage: "design", seq: 1 },
    ])
    .returning();
  [{ id: lineTheirs }] = await db
    .insert(costLines)
    .values({ owner: "order", ownerId: theirs, type: "design", amountNet: "100" })
    .returning();
  [{ id: stoneTheirs }] = await db.insert(stones).values({ kind: "lab", costPln: "50", orderId: theirs }).returning();
}, 60_000);

describe("akcje zleceń – pracownik z „własnymi zleceniami”", () => {
  const attempts: [string, () => Promise<unknown>][] = [
    ["zapis formularza", () => a.saveOrderAction(theirs, {}, form({ designDescription: "przejęte" }))],
    ["zmiana statusu", () => a.setOrderStatusAction(theirs, form({ status: "done" }))],
    ["edycja etapu", () => a.updateStageAction(theirs, stageTheirs, {}, form({ status: "done" }))],
    ["etap cudzego zlecenia przez własne", () => a.updateStageAction(mine, stageTheirs, {}, form({ status: "done" }))],
    ["dodanie etapu", () => a.addStageAction(theirs, form({ stage: "casting" }))],
    ["usunięcie etapu", () => a.removeStageAction(theirs, stageTheirs)],
    ["usunięcie cudzego etapu przez własne", () => a.removeStageAction(mine, stageTheirs)],
    ["dodanie kosztu", () => a.addCostLineAction(theirs, {}, form({ type: "design", amount: "1", currency: "PLN" }))],
    ["usunięcie kosztu", () => a.removeCostLineAction(theirs, lineTheirs)],
    ["usunięcie cudzego kosztu przez własne", () => a.removeCostLineAction(mine, lineTheirs)],
    ["masy", () => a.saveWeightsAction(theirs, {}, form({ castingGrams: "9" }))],
    ["przypięcie kamienia", () => a.attachStoneAction(theirs, {}, form({ stoneId: stoneTheirs }))],
    ["przepięcie cudzego kamienia do własnego", () => a.attachStoneAction(mine, {}, form({ stoneId: stoneTheirs }))],
    ["odpięcie kamienia", () => a.detachStoneAction(theirs, stoneTheirs)],
    ["odpięcie cudzego kamienia przez własne", () => a.detachStoneAction(mine, stoneTheirs)],
    ["przeliczenie migawki", () => a.refreshSnapshotAction(theirs, {})],
    ["usunięcie zlecenia", () => a.deleteOrderAction(theirs, {})],
    ["pole z listy", () => a.updateOrderFieldAction(theirs, "status", "done")],
  ];

  it.each(attempts)("%s: odmowa i cudze zlecenie bez zmian", async (_name, run) => {
    session.user = own;
    const before = await snapshot(theirs);
    const r = await run().then(
      (v) => v,
      (e: unknown) => e,
    );
    const denied =
      r instanceof Error ? /uprawnie|Forbidden|Brak|przypisany/i.test(`${r.name} ${r.message}`) : /uprawnie|przypisany/i.test(String((r as { error?: string })?.error));
    expect(denied, JSON.stringify(r)).toBe(true);
    expect(await snapshot(theirs)).toEqual(before);
  });

  it("na własnym zleceniu te same akcje działają", async () => {
    session.user = own;
    expect(await a.updateOrderFieldAction(mine, "status", "in_production")).toEqual({});
    expect((await snapshot(mine)).o.status).toBe("in_production");
    expect((await a.updateStageAction(mine, stageMine, {}, form({ status: "done" }))).ok).toBeTruthy();
    expect((await snapshot(mine)).stages[0].status).toBe("done");
  });
});

describe("opiekun przy zapisie zlecenia", () => {
  const createdId = async (fd: FormData) => {
    const r = await a.saveOrderAction(null, {}, fd).catch((e: { digest?: string }) => e);
    const m = /\/zlecenia\/([0-9a-f-]{36})/.exec((r as { digest?: string }).digest ?? "");
    expect(m, JSON.stringify(r)).not.toBeNull();
    return m![1];
  };
  const ownerOf = async (id: string) => (await db.select().from(workshopOrders).where(eq(workshopOrders.id, id)))[0].ownerId;

  it("„własne”: nowe zlecenie zawsze na siebie, nawet gdy formularz wskazuje innego", async () => {
    session.user = own;
    const id = await createdId(form({ ownerId: other.id }));
    expect(await ownerOf(id)).toBe(own.id);
  });

  it("„własne”: przy edycji własnego zlecenia nie da się oddać go innemu", async () => {
    session.user = own;
    expect((await a.saveOrderAction(mine, {}, form({ ownerId: other.id }))).ok).toBeTruthy();
    expect(await ownerOf(mine)).toBe(own.id);
  });

  it("admin: pusty wybór czyści opiekuna; zły identyfikator to błąd, nie wyczyszczenie", async () => {
    session.user = admin;
    const id = await createdId(form({ ownerId: own.id }));
    expect(await ownerOf(id)).toBe(own.id);
    expect((await a.saveOrderAction(id, {}, form({ ownerId: "zepsute" }))).error).toMatch(/projektant/i);
    expect(await ownerOf(id)).toBe(own.id);
    expect((await a.saveOrderAction(id, {}, form({ ownerId: "" }))).ok).toBeTruthy();
    expect(await ownerOf(id)).toBeNull();
  });

  it("admin: nie przypisze zablokowanego, ale zapis zlecenia z zablokowanym opiekunem go nie czyści", async () => {
    session.user = admin;
    const id = await createdId(form({}));
    expect((await a.saveOrderAction(id, {}, form({ ownerId: blocked.id }))).error).toMatch(/aktywnym/);
    await db.update(workshopOrders).set({ ownerId: blocked.id }).where(eq(workshopOrders.id, id));
    expect((await a.saveOrderAction(id, {}, form({ ownerId: blocked.id, designDescription: "x" }))).ok).toBeTruthy();
    expect(await ownerOf(id)).toBe(blocked.id);
  });
});

describe("edycja zlecenia nie czyści pól, których formularz nie pokazuje", () => {
  it("pracownik bez „Kwot w zleceniach”: rozliczenie, data realizacji i link do Dysku bez zmian", async () => {
    const [o] = await db
      .insert(workshopOrders)
      .values({
        number: "PR-2026-8100",
        ownerId: other.id,
        completedAt: "2026-05-01",
        driveUrl: "https://drive.example/x",
        revenueNet: "100.00",
        vatRate: "0.08",
        invoices: [{ type: "invoice", number: "FV/1" }],
        designDescription: "stary opis",
      })
      .returning();
    session.user = other; // tylko orders.own – sekcja „Rozliczenie” nie jest renderowana
    expect((await a.saveOrderAction(o.id, {}, form({ designDescription: "nowy opis" }))).ok).toBeTruthy();
    const [after] = await db.select().from(workshopOrders).where(eq(workshopOrders.id, o.id));
    expect(after).toMatchObject({
      designDescription: "nowy opis",
      completedAt: "2026-05-01",
      driveUrl: "https://drive.example/x",
      revenueNet: "100.00",
      vatRate: "0.0800",
      invoices: [{ type: "invoice", number: "FV/1" }],
    });
  });

  it("pole obecne w formularzu, ale puste – czyści wartość (świadome usunięcie)", async () => {
    const [o] = await db.insert(workshopOrders).values({ number: "PR-2026-8101", ownerId: own.id, driveUrl: "https://drive.example/y" }).returning();
    session.user = own;
    expect((await a.saveOrderAction(o.id, {}, form({ driveUrl: "" }))).ok).toBeTruthy();
    const [after] = await db.select().from(workshopOrders).where(eq(workshopOrders.id, o.id));
    expect(after.driveUrl).toBeNull();
  });
});

describe("klient zlecenia a dostęp do danych klientów", () => {
  it("pracownik bez „Klienci i leady” nie zmieni klienta zlecenia ręcznie dopisanym polem", async () => {
    const { clients } = await import("@/db/schema");
    const [c1, c2] = await db
      .insert(clients)
      .values([
        { name: "Klient A", normalizedName: "klient a" },
        { name: "Klient B", normalizedName: "klient b" },
      ])
      .returning();
    const [o] = await db.insert(workshopOrders).values({ number: "PR-2026-8200", ownerId: own.id, clientId: c1.id }).returning();
    session.user = own; // orders.own + orders.finance, bez clients
    expect((await a.saveOrderAction(o.id, {}, form({ clientId: c2.id, designDescription: "x" }))).ok).toBeTruthy();
    const [after] = await db.select().from(workshopOrders).where(eq(workshopOrders.id, o.id));
    expect(after.clientId).toBe(c1.id);
    expect(after.designDescription).toBe("x");
  });

  it("nowe zlecenie od pracownika bez dostępu do klientów: bez klienta, nawet z dopisanym polem", async () => {
    const { clients } = await import("@/db/schema");
    const [c] = await db.insert(clients).values({ name: "Klient C", normalizedName: "klient c" }).returning();
    session.user = own;
    const r = await a.saveOrderAction(null, {}, form({ clientId: c.id })).catch((e: { digest?: string }) => e);
    const id = /\/zlecenia\/([0-9a-f-]{36})/.exec((r as { digest?: string }).digest ?? "")![1];
    const [o] = await db.select().from(workshopOrders).where(eq(workshopOrders.id, id));
    expect(o.clientId).toBeNull();
  });

  it("z dostępem do klientów zmiana klienta działa (regresja)", async () => {
    const { clients } = await import("@/db/schema");
    const [c1, c2] = await db
      .insert(clients)
      .values([
        { name: "Klient D", normalizedName: "klient d" },
        { name: "Klient E", normalizedName: "klient e" },
      ])
      .returning();
    const [o] = await db.insert(workshopOrders).values({ number: "PR-2026-8300", clientId: c1.id }).returning();
    session.user = admin;
    expect((await a.saveOrderAction(o.id, {}, form({ clientId: c2.id }))).ok).toBeTruthy();
    expect((await db.select().from(workshopOrders).where(eq(workshopOrders.id, o.id)))[0].clientId).toBe(c2.id);
  });

  it("pracownik bez „Klienci i leady”: typ zakupu, opinia i wysoki potencjał bez zmian (także podrobione pola)", async () => {
    await db.update(workshopOrders).set({ purchaseType: "gift_milestone", reviewStatus: "request_1", highPotential: true }).where(eq(workshopOrders.id, theirs));
    session.user = other;
    const r = await a.saveOrderAction(theirs, {}, form({ designDescription: "zmiana projektu", purchaseType: "engagement", reviewStatus: "done" }));
    expect(r.ok).toBeTruthy();
    const [o] = await db.select().from(workshopOrders).where(eq(workshopOrders.id, theirs));
    expect([o.purchaseType, o.reviewStatus, o.highPotential, o.designDescription]).toEqual(["gift_milestone", "request_1", true, "zmiana projektu"]);
  });

  it("nowe zlecenie od pracownika bez dostępu do klientów: bez typu zakupu, opinii i potencjału", async () => {
    session.user = other;
    await expect(a.saveOrderAction(null, {}, form({ purchaseType: "engagement", reviewStatus: "done", highPotential: "on" }))).rejects.toThrow("NEXT_REDIRECT");
    const [o] = await db.select().from(workshopOrders).where(eq(workshopOrders.ownerId, other.id)).orderBy(desc(workshopOrders.createdAt)).limit(1);
    expect([o.purchaseType, o.reviewStatus, o.highPotential]).toEqual([null, null, null]);
  });

  it("z dostępem do klientów odznaczenie „Wysoki potencjał” zapisuje false (checkbox nadal działa)", async () => {
    await db.update(workshopOrders).set({ highPotential: true }).where(eq(workshopOrders.id, theirs));
    session.user = admin;
    expect((await a.saveOrderAction(theirs, {}, form({ designDescription: "admin" }))).ok).toBeTruthy();
    expect((await db.select().from(workshopOrders).where(eq(workshopOrders.id, theirs)))[0].highPotential).toBe(false);
  });

  it("setter: admin przypisuje i usuwa; „własne” nie zmieni settera (pole ignorowane); zły identyfikator – błąd", async () => {
    session.user = admin;
    expect((await a.saveOrderAction(theirs, {}, form({ setterId: own.id }))).ok).toBeTruthy();
    const setter = async () => (await db.select().from(workshopOrders).where(eq(workshopOrders.id, theirs)))[0].setterId;
    expect(await setter()).toBe(own.id);
    session.user = other;
    expect((await a.saveOrderAction(theirs, {}, form({ setterId: other.id, designDescription: "x" }))).ok).toBeTruthy();
    expect(await setter()).toBe(own.id);
    session.user = admin;
    expect((await a.saveOrderAction(theirs, {}, form({ setterId: "zle" }))).error).toBeTruthy();
    expect((await a.saveOrderAction(theirs, {}, form({ setterId: blocked.id }))).error).toMatch(/setter/i);
    expect((await a.saveOrderAction(theirs, {}, form({ setterId: "" }))).ok).toBeTruthy();
    expect(await setter()).toBeNull();
  });

  it("setter ma dostęp do zlecenia (zapis) jak projektant", async () => {
    await db.update(workshopOrders).set({ setterId: own.id }).where(eq(workshopOrders.id, theirs));
    session.user = own;
    expect((await a.saveOrderAction(theirs, {}, form({ designDescription: "od settera" }))).ok).toBeTruthy();
    await db.update(workshopOrders).set({ setterId: null }).where(eq(workshopOrders.id, theirs));
  });
});
