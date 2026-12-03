"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import type { ActionResult } from "@/components/action-form";
import { audit } from "@/server/audit";
import { consumeLoginToken, createLoginToken, createSession, destroySession } from "@/server/auth/session";
import { devLoginEnabled, findUserByEmail, homeFor } from "@/server/auth/users";
import { sendMail } from "@/server/mail";
import { eq } from "drizzle-orm";
import { users } from "@/db/schema";

const GENERIC_OK = "Jeśli konto istnieje i jest aktywne, wysłaliśmy link logowania (ważny 15 minut).";

export async function requestMagicLinkAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const email = z.email().safeParse(String(fd.get("email") ?? "").trim());
  if (!email.success) return { error: "Podaj poprawny adres e-mail." };
  const { db } = await getDb();
  const user = await findUserByEmail(db, email.data);
  if (user?.active) {
    const token = await createLoginToken(db, user.id);
    const url = `${process.env.APP_URL ?? "http://localhost:3000"}/login/link?token=${token}`;
    await sendMail({
      to: user.email,
      subject: "Link logowania – Master File",
      text: `Aby się zalogować, otwórz link (ważny 15 minut, jednorazowy):\n\n${url}\n\nJeśli to nie Ty, zignoruj tę wiadomość.`,
    });
  }
  return { ok: GENERIC_OK };
}

/** Potwierdzenie linku przyciskiem (POST), żeby skanery poczty nie zużywały tokenu. */
export async function confirmMagicLinkAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const token = String(fd.get("token") ?? "");
  const { db } = await getDb();
  const user = await consumeLoginToken(db, token);
  if (!user) return { error: "Link jest nieważny lub został już użyty. Poproś o nowy." };
  await createSession(db, user);
  await audit(db, { userId: user.id, entityType: "user", entityId: user.id, action: "login", diff: { method: "email" } });
  redirect(homeFor(user.role));
}

export async function devLoginAction(fd: FormData) {
  if (!devLoginEnabled()) throw new Error("Logowanie deweloperskie jest wyłączone.");
  const { db } = await getDb();
  const [user] = await db.select().from(users).where(eq(users.id, String(fd.get("userId"))));
  if (!user?.active) throw new Error("Nieznany użytkownik.");
  await createSession(db, user);
  redirect(homeFor(user.role));
}

export async function logoutAction() {
  const { db } = await getDb();
  await destroySession(db);
  redirect("/login");
}
