import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { can, type Action } from "./policy";
import { readSessionUser, type SessionUser } from "./session";

/** Bieżący użytkownik (raz na żądanie). */
export const currentUser = cache(async (): Promise<SessionUser | null> => {
  const { db } = await getDb();
  return readSessionUser(db);
});

export class ForbiddenError extends Error {
  constructor(action: string) {
    super(`Brak uprawnień: ${action}`);
  }
}

/** Wymaga zalogowania; dla stron: przekierowanie na /login. */
export async function requireUser(): Promise<SessionUser> {
  const user = await currentUser();
  if (!user) redirect("/login");
  return user;
}

/** Wymaga uprawnienia; podwykonawca trafia do portalu, a pozostali dostają błąd 403. */
export async function requirePermission(action: Action): Promise<SessionUser> {
  const user = await requireUser();
  if (!can(user.role, action)) {
    if (user.role === "contractor") redirect("/portal");
    // Stabilna alternatywa dla eksperymentalnego forbidden(): pulpit z komunikatem.
    redirect(`/?brak-dostepu=${encodeURIComponent(action)}`);
  }
  return user;
}

/** Wersja dla akcji serwera: bez przekierowania, zawsze wyjątek. */
export async function assertPermission(action: Action): Promise<SessionUser> {
  const user = await currentUser();
  if (!user || !can(user.role, action)) throw new ForbiddenError(action);
  return user;
}

/** Dla Route Handlerów (eksport, PDF): zwraca użytkownika albo null. */
export async function userWith(action: Action): Promise<SessionUser | null> {
  const user = await currentUser();
  return user && can(user.role, action) ? user : null;
}
