import { decodeIdToken } from "arctic";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db/client";
import { users } from "@/db/schema";
import { audit } from "@/server/audit";
import { createSession } from "@/server/auth/session";
import { findUserByEmail, homeFor, normalizeEmail } from "@/server/auth/users";
import { googleClient } from "@/server/auth/google";

const fail = (code: string) => NextResponse.redirect(new URL(`/login?error=${code}`, process.env.APP_URL ?? "http://localhost:3000"));

export async function GET(req: NextRequest) {
  const store = await cookies();
  const state = req.nextUrl.searchParams.get("state");
  const code = req.nextUrl.searchParams.get("code");
  const savedState = store.get("g_state")?.value;
  const verifier = store.get("g_verifier")?.value;
  store.delete("g_state");
  store.delete("g_verifier");
  if (!state || !code || !verifier || state !== savedState) return fail("google");

  let claims: { email?: string; email_verified?: boolean; name?: string; hd?: string };
  try {
    const tokens = await googleClient().validateAuthorizationCode(code, verifier);
    claims = decodeIdToken(tokens.idToken()) as typeof claims;
  } catch {
    return fail("google");
  }
  if (!claims.email || !claims.email_verified) return fail("google");

  const { db } = await getDb();
  let user = await findUserByEmail(db, claims.email);
  if (!user) {
    // Nowe konto tylko dla domeny firmowej, z rolą pracownika (FR-120, NFR-04).
    const allowed = (process.env.AUTH_ALLOWED_DOMAINS ?? "").split(",").map((d) => d.trim().toLowerCase()).filter(Boolean);
    const domain = claims.email.split("@")[1]?.toLowerCase();
    if (!domain || !allowed.includes(domain)) return fail("domain");
    [user] = await db.insert(users).values({ email: normalizeEmail(claims.email), name: claims.name ?? null, role: "staff" }).returning();
  }
  if (!user.active) return fail("inactive");
  await createSession(db, user);
  await audit(db, { userId: user.id, entityType: "user", entityId: user.id, action: "login", diff: { method: "google" } });
  return NextResponse.redirect(new URL(homeFor(user.role), process.env.APP_URL ?? "http://localhost:3000"));
}
