import { generateCodeVerifier, generateState } from "arctic";
import { googleClient } from "@/server/auth/google";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export async function GET() {
  if (!process.env.AUTH_GOOGLE_ID) return NextResponse.redirect(new URL("/login", process.env.APP_URL));
  const state = generateState();
  const verifier = generateCodeVerifier();
  const url = googleClient().createAuthorizationURL(state, verifier, ["openid", "email", "profile"]);
  const store = await cookies();
  const opts = { httpOnly: true, sameSite: "lax" as const, path: "/", maxAge: 600, secure: process.env.NODE_ENV === "production" };
  store.set("g_state", state, opts);
  store.set("g_verifier", verifier, opts);
  return NextResponse.redirect(url);
}
