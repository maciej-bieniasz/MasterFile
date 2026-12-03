import "server-only";
import { Google } from "arctic";

export function googleClient() {
  const base = process.env.APP_URL ?? "http://localhost:3000";
  return new Google(process.env.AUTH_GOOGLE_ID!, process.env.AUTH_GOOGLE_SECRET!, `${base}/login/google/callback`);
}
