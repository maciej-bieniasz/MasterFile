import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import type { Db } from "@/db/client";
import { orderStages, users, workshopOrders } from "@/db/schema";
import { ForbiddenError, seesAllOrders, type Subject } from "./auth/policy";

type User = Subject & { id: string };

/** Filtr opiekuna dla list zleceń: id pracownika z „własnymi zleceniami”, undefined = wszystkie. */
export function ordersOwnerFilter(user: User): string | undefined {
  return seesAllOrders(user) ? undefined : user.id;
}

/** Zlecenie istnieje i użytkownik może je widzieć/zmieniać (opiekun albo „wszystkie zlecenia”). */
export async function assertOrderAccess(db: Db, user: User, orderId: string): Promise<void> {
  const [o] = await db
    .select({ ownerId: workshopOrders.ownerId })
    .from(workshopOrders)
    .where(and(eq(workshopOrders.id, orderId), isNull(workshopOrders.deletedAt)));
  if (!o) throw new OrderNotFoundError();
  if (!seesAllOrders(user) && o.ownerId !== user.id) throw new ForbiddenError("orders.read");
}

export class OrderNotFoundError extends Error {
  constructor() {
    super("Nie znaleziono zlecenia.");
  }
}

/** Wersja logiczna dla stron i plików: brak dostępu / brak zlecenia → false; inne błędy (np. bazy) lecą dalej. */
export async function hasOrderAccess(db: Db, user: User, orderId: string): Promise<boolean> {
  try {
    await assertOrderAccess(db, user, orderId);
    return true;
  } catch (e) {
    if (e instanceof ForbiddenError || e instanceof OrderNotFoundError) return false;
    throw e;
  }
}

/** Etap należy do wskazanego zlecenia (chroni przed podmianą identyfikatora etapu w żądaniu). */
export async function assertStageInOrder(db: Db, stageId: string, orderId: string): Promise<void> {
  const [s] = await db.select({ orderId: orderStages.orderId }).from(orderStages).where(eq(orderStages.id, stageId));
  if (!s || s.orderId !== orderId) throw new ForbiddenError("orders.write");
}

/**
 * Opiekun zapisywany w zleceniu: pracownik z „własnymi zleceniami” zawsze zakłada na siebie (pole z formularza ignorowane),
 * a z „wszystkimi” – wybiera dowolnego (albo brak). undefined = pole nie było wysłane, nie zmieniaj.
 */
export function resolveOwner(user: User, requested: string | null | undefined): string | null | undefined {
  if (requested === undefined) return undefined;
  return seesAllOrders(user) ? requested : user.id;
}

/** Opiekun musi być aktywnym pracownikiem albo adminem (null = brak opiekuna). */
export async function assertValidOwner(db: Db, ownerId: string | null | undefined): Promise<void> {
  if (!ownerId) return;
  const [u] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.id, ownerId), eq(users.active, true), inArray(users.role, ["admin", "staff"])));
  if (!u) throw new Error("Wybrany opiekun nie istnieje albo nie jest aktywnym pracownikiem.");
}

/** Lista do wyboru opiekuna: aktywni pracownicy i admini. */
export async function ownerOptions(db: Db, currentOwnerId?: string | null) {
  const rows = await db
    .select({ id: users.id, name: users.name, email: users.email })
    .from(users)
    .where(and(eq(users.active, true), inArray(users.role, ["admin", "staff"])))
    .orderBy(asc(users.name), asc(users.email));
  const out = rows.map((u) => ({ value: u.id, label: u.name ?? u.email }));
  // Dotychczasowy opiekun zablokowany lub bez roli pracownika: zostaje na liście, żeby zapis go nie wyczyścił.
  if (currentOwnerId && !out.some((o) => o.value === currentOwnerId)) {
    const [u] = await db.select({ name: users.name, email: users.email }).from(users).where(eq(users.id, currentOwnerId));
    if (u) out.push({ value: currentOwnerId, label: `${u.name ?? u.email} (nieaktywny)` });
  }
  return out;
}
