/** Zapis macierzy dostępów: tylko admin; nieprawidłowa lista pracowników odrzucana. */
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { users as usersTable } from "@/db/schema";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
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
const { users } = await import("@/db/schema");
const { saveAccessAction } = await import("./actions");

type U = typeof usersTable.$inferSelect;
let db: Awaited<ReturnType<typeof getDb>>["db"];
let admin: U, staff: U;
const form = (entries: [string, string][]) => {
  const f = new FormData();
  for (const [k, v] of entries) f.append(k, v);
  return f;
};
const perms = async (id: string) => (await db.select().from(users).where(eq(users.id, id)))[0].permissions;

beforeAll(async () => {
  const h = await getDb();
  db = h.db;
  await h.migrate();
  [admin, staff] = await db
    .insert(users)
    .values([
      { email: "adm@test", role: "admin" },
      { email: "prac@test", role: "staff", permissions: ["orders.own"] },
    ])
    .returning();
}, 60_000);

describe("saveAccessAction", () => {
  it("pracownik nie zmieni dostępów (także sobie)", async () => {
    session.user = staff;
    const r = await saveAccessAction({}, form([["users[]", staff.id], [`perm:${staff.id}`, "finance"]]));
    expect(r.error).toMatch(/uprawnień/);
    expect(await perms(staff.id)).toEqual(["orders.own"]);
  });
  it("admin: zaznaczone zakładki zapisane; brak zaznaczeń = brak dostępu", async () => {
    session.user = admin;
    expect((await saveAccessAction({}, form([["users[]", staff.id], [`perm:${staff.id}`, "orders.own"], [`perm:${staff.id}`, "clients"]]))).ok).toBeTruthy();
    expect(await perms(staff.id)).toEqual(["orders.own", "clients"]);
    expect((await saveAccessAction({}, form([["users[]", staff.id]]))).ok).toBeTruthy();
    expect(await perms(staff.id)).toEqual([]);
  });
  it("admin: zła lista pracowników albo konto admina w macierzy – błąd, nic nie zapisane", async () => {
    session.user = admin;
    const adminBefore = await perms(admin.id);
    expect((await saveAccessAction({}, form([["users[]", "nie-uuid"]]))).error).toBeTruthy();
    expect((await saveAccessAction({}, form([]))).error).toBeTruthy();
    expect((await saveAccessAction({}, form([["users[]", admin.id], [`perm:${admin.id}`, "finance"]]))).error).toMatch(/pracownik/);
    expect(await perms(admin.id)).toEqual(adminBefore);
  });
});
