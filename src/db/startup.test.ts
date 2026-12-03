import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { count, eq } from "drizzle-orm";
import { createDb } from "./client";
import { marginRules, marginRuleSets, users } from "./schema";
import { seed } from "./seed";
import { ensureBootstrapUsers } from "@/server/auth/users";

describe("start aplikacji: migracje + dane startowe w jednym kroku", () => {
  it("startup() migruje i wykonuje krok startowy; powtórny start nic nie dubluje", async () => {
    const h = await createDb("pglite://memory");
    vi.stubEnv("BOOTSTRAP_ADMIN_EMAIL", "Szef@Test.PL");
    const step = async (db: typeof h.db) => {
      await seed(db);
      await ensureBootstrapUsers(db);
    };
    await h.startup(step);
    await Promise.all([h.startup(step), h.startup(step)]); // „kilka instancji naraz”
    const admins = await h.db.select().from(users).where(eq(users.email, "szef@test.pl"));
    expect(admins).toHaveLength(1);
    const [{ sets }] = await h.db.select({ sets: count() }).from(marginRuleSets);
    const [{ rules }] = await h.db.select({ rules: count() }).from(marginRules);
    expect(sets).toBe(1);
    expect(rules).toBeGreaterThan(0);
    vi.unstubAllEnvs();
    await h.close();
  }, 60_000);
});
