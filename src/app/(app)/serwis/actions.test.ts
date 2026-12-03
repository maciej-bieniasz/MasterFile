/** Serwis: osoba bez „Klienci i leady” nie ustawia ani nie zmienia klienta, nawet podrabiając pole formularza. */
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { users as usersTable } from "@/db/schema";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { digest: `NEXT_REDIRECT;${url}` });
  }),
}));
vi.mock("server-only", () => ({}));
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

const { eq } = await import("drizzle-orm");
const { getDb } = await import("@/db/client");
const { clients, serviceTickets, users } = await import("@/db/schema");
const a = await import("./actions");

type Db = Awaited<ReturnType<typeof getDb>>["db"];
let db: Db;
let admin: typeof usersTable.$inferSelect, staff: typeof usersTable.$inferSelect;
let c1: string, c2: string;

function form(values: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, v);
  return f;
}
async function createAs(u: typeof usersTable.$inferSelect, values: Record<string, string>) {
  session.user = u;
  try {
    await a.saveTicketAction(null, {}, form(values));
  } catch (e) {
    const url = String((e as { digest?: string }).digest ?? "").split(";")[1];
    if (!url) throw e;
    return url.split("/").pop()!;
  }
  throw new Error("brak przekierowania");
}
const ticket = async (id: string) => (await db.select().from(serviceTickets).where(eq(serviceTickets.id, id)))[0];

beforeAll(async () => {
  const h = await getDb();
  db = h.db;
  await h.migrate();
  [admin, staff] = await db
    .insert(users)
    .values([
      { email: "admin@test", role: "admin" },
      { email: "serwis@test", role: "staff", permissions: ["service"] },
    ])
    .returning();
  [{ id: c1 }, { id: c2 }] = await db
    .insert(clients)
    .values([
      { name: "Klient A", normalizedName: "klient a" },
      { name: "Klient B", normalizedName: "klient b" },
    ])
    .returning();
}, 60_000);

describe("saveTicketAction a dane klienta", () => {
  it("pracownik bez dostępu do klientów: podrobiony clientId przy tworzeniu jest ignorowany", async () => {
    const id = await createAs(staff, { clientId: c1, serviceType: "repair", status: "todo" });
    expect((await ticket(id)).clientId).toBeNull();
  });

  it("pracownik bez dostępu: edycja nie zmienia ani nie kasuje klienta ustawionego przez admina", async () => {
    const id = await createAs(admin, { clientId: c1, serviceType: "repair", status: "todo" });
    expect((await ticket(id)).clientId).toBe(c1);
    session.user = staff;
    expect(await a.saveTicketAction(id, {}, form({ clientId: c2, serviceType: "repair", item: "zmiana", status: "todo" }))).not.toHaveProperty("error");
    expect(await a.saveTicketAction(id, {}, form({ serviceType: "repair", item: "zmiana 2", status: "todo" }))).not.toHaveProperty("error");
    const t = await ticket(id);
    expect(t.clientId).toBe(c1);
    expect(t.item).toBe("zmiana 2");
  });

  it("admin może zmienić i usunąć klienta", async () => {
    const id = await createAs(admin, { clientId: c1, serviceType: "repair", status: "todo" });
    session.user = admin;
    await a.saveTicketAction(id, {}, form({ clientId: c2, serviceType: "repair", status: "todo" }));
    expect((await ticket(id)).clientId).toBe(c2);
    await a.saveTicketAction(id, {}, form({ clientId: "", serviceType: "repair", status: "todo" }));
    expect((await ticket(id)).clientId).toBeNull();
  });
});
