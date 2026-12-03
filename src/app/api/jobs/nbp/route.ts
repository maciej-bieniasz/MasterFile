import { createHash, timingSafeEqual } from "node:crypto";
import { runNbpSync } from "@/server/jobs";

/** Porównanie sekretu w stałym czasie (skróty mają równą długość, więc długość sekretu też nie wycieka). */
function sameSecret(given: string, expected: string): boolean {
  const h = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(h(given), h(expected));
}

/** Pobranie kursów NBP i ceny złota – wywoływane przez harmonogram (nagłówek Authorization: Bearer JOBS_SECRET). */
export async function POST(req: Request) {
  // trim: sekret z Secret Managera / pliku często kończy się znakiem nowej linii.
  const secret = process.env.JOBS_SECRET?.trim();
  if (!secret) return new Response("Nie znaleziono", { status: 404 });
  const auth = req.headers.get("authorization") ?? "";
  if (!auth.startsWith("Bearer ") || !sameSecret(auth.slice("Bearer ".length), secret)) {
    return new Response("Brak dostępu", { status: 401 });
  }
  try {
    const r = await runNbpSync();
    return Response.json({ ok: true, ...r });
  } catch {
    return Response.json({ ok: false }, { status: 500 });
  }
}
