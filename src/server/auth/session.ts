import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import type { Db } from "@/db/client";
import { loginTokens, sessions, users } from "@/db/schema";

export const SESSION_COOKIE = "mf_session";
const DAY = 24 * 60 * 60 * 1000;
export const SESSION_TTL = { staff: 14 * DAY, admin: 14 * DAY, contractor: 30 * DAY } as const;
const LOGIN_TOKEN_TTL = 15 * 60 * 1000;

const hash = (token: string) => createHash("sha256").update(token).digest("hex");
const newToken = () => randomBytes(32).toString("base64url");

export type SessionUser = typeof users.$inferSelect;

export async function createSession(db: Db, user: SessionUser) {
  const token = newToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL[user.role]);
  const ua = (await headers()).get("user-agent")?.slice(0, 300) ?? null;
  await db.insert(sessions).values({ id: hash(token), userId: user.id, expiresAt, userAgent: ua });
  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production" && (process.env.APP_URL ?? "").startsWith("https"),
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function readSessionUser(db: Db): Promise<SessionUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const rows = await db
    .select({ user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, hash(token)), gt(sessions.expiresAt, new Date())))
    .limit(1);
  const user = rows[0]?.user;
  return user && user.active ? user : null;
}

export async function destroySession(db: Db) {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await db.delete(sessions).where(eq(sessions.id, hash(token)));
  store.delete(SESSION_COOKIE);
}

/** Wylogowuje użytkownika ze wszystkich urządzeń (np. po blokadzie konta). */
export async function destroyAllSessions(db: Db, userId: string) {
  await db.delete(sessions).where(eq(sessions.userId, userId));
}

export async function createLoginToken(db: Db, userId: string) {
  const token = newToken();
  await db
    .insert(loginTokens)
    .values({ id: hash(token), userId, expiresAt: new Date(Date.now() + LOGIN_TOKEN_TTL) });
  return token;
}

/** Zużywa token logowania (jednorazowy). Zwraca użytkownika albo null. */
export async function consumeLoginToken(db: Db, token: string): Promise<SessionUser | null> {
  const rows = await db
    .update(loginTokens)
    .set({ usedAt: new Date() })
    .where(
      and(eq(loginTokens.id, hash(token)), isNull(loginTokens.usedAt), gt(loginTokens.expiresAt, new Date())),
    )
    .returning({ userId: loginTokens.userId });
  if (!rows[0]) return null;
  const [user] = await db.select().from(users).where(eq(users.id, rows[0].userId));
  return user?.active ? user : null;
}
