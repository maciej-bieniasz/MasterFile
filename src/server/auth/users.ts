import "server-only";
import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { contractors, users } from "@/db/schema";

export const devLoginEnabled = () =>
  process.env.AUTH_DEV_LOGIN === "true" && process.env.NODE_ENV !== "production";

export const googleLoginEnabled = () =>
  Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);

export const normalizeEmail = (e: string) => e.trim().toLowerCase();

export async function findUserByEmail(db: Db, email: string) {
  const [u] = await db.select().from(users).where(eq(users.email, normalizeEmail(email)));
  return u ?? null;
}

/** Pierwszy admin z BOOTSTRAP_ADMIN_EMAIL oraz konta testowe przy AUTH_DEV_LOGIN. */
export async function ensureBootstrapUsers(db: Db) {
  const adminEmail = process.env.BOOTSTRAP_ADMIN_EMAIL;
  if (adminEmail && !(await findUserByEmail(db, adminEmail))) {
    // onConflictDoNothing: inna instancja mogła właśnie utworzyć to samo konto.
    await db.insert(users).values({ email: normalizeEmail(adminEmail), name: "Administrator", role: "admin" }).onConflictDoNothing();
  }
  if (!devLoginEnabled()) return;

  const devUsers = [
    { email: "admin@lokalnie.test", name: "Admin (lokalny)", role: "admin" as const },
    { email: "pracownik@lokalnie.test", name: "Pracownik (lokalny)", role: "staff" as const },
  ];
  for (const u of devUsers) {
    if (!(await findUserByEmail(db, u.email))) await db.insert(users).values(u).onConflictDoNothing();
  }
  if (!(await findUserByEmail(db, "podwykonawca@lokalnie.test"))) {
    const [c] = await db
      .insert(contractors)
      .values({ name: "Podwykonawca testowy", specialties: ["casting", "setting"] })
      .returning();
    await db.insert(users).values({
      email: "podwykonawca@lokalnie.test",
      name: "Podwykonawca (lokalny)",
      role: "contractor",
      contractorId: c.id,
    });
  }
}

export const homeFor = (role: "admin" | "staff" | "contractor") => (role === "contractor" ? "/portal" : "/");
