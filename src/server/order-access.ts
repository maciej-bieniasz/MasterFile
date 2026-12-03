import { and, asc, eq, inArray, isNull, or, type SQL } from "drizzle-orm";
import type { Db } from "@/db/client";
import { orderStages, users, workshopOrders } from "@/db/schema";
import { ForbiddenError, seesAllOrders, type Subject } from "./auth/policy";

type User = Subject & { id: string };

/** Filtr „moich zleceń”: id pracownika z „własnymi zleceniami”, undefined = wszystkie (użyj z assignedTo). */
export function ordersOwnerFilter(user: User): string | undefined {
  return seesAllOrders(user) ? undefined : user.id;
}

/** Zlecenia przypisane do pracownika: jest w nich projektantem (owner_id) albo setterem (setter_id). */
export function assignedTo(userId: string): SQL {
  return or(eq(workshopOrders.ownerId, userId), eq(workshopOrders.setterId, userId))!;
}

/** Zlecenie istnieje i użytkownik może je widzieć/zmieniać (projektant, setter albo „wszystkie zlecenia”). */
export async function assertOrderAccess(db: Db, user: User, orderId: string): Promise<void> {
  const [o] = await db
    .select({ ownerId: workshopOrders.ownerId, setterId: workshopOrders.setterId })
    .from(workshopOrders)
    .where(and(eq(workshopOrders.id, orderId), isNull(workshopOrders.deletedAt)));
  if (!o) throw new OrderNotFoundError();
  if (!seesAllOrders(user) && o.ownerId !== user.id && o.setterId !== user.id) throw new ForbiddenError("orders.read");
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
 * Projektant zapisywany w zleceniu: pracownik z „własnymi zleceniami” zawsze zakłada na siebie (pole z formularza ignorowane),
 * a z „wszystkimi” – wybiera dowolnego (albo brak). undefined = pole nie było wysłane, nie zmieniaj.
 */
export function resolveOwner(user: User, requested: string | null | undefined): string | null | undefined {
  if (requested === undefined) return undefined;
  return seesAllOrders(user) ? requested : user.id;
}

/** Projektant/setter musi być aktywnym pracownikiem albo adminem (null = brak). */
export async function assertValidOwner(db: Db, ownerId: string | null | undefined, role: "projektant" | "setter" = "projektant"): Promise<void> {
  if (!ownerId) return;
  const [u] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.id, ownerId), eq(users.active, true), inArray(users.role, ["admin", "staff"])));
  if (!u) throw new Error(`Wybrany ${role} nie istnieje albo nie jest aktywnym pracownikiem.`);
}

/** Lista do wyboru projektanta/settera: aktywni pracownicy i admini (+ obecnie przypisani, nawet nieaktywni). */
export async function ownerOptions(db: Db, ...current: (string | null | undefined)[]) {
  const rows = await db
    .select({ id: users.id, name: users.name, email: users.email })
    .from(users)
    .where(and(eq(users.active, true), inArray(users.role, ["admin", "staff"])))
    .orderBy(asc(users.name), asc(users.email));
  const out = rows.map((u) => ({ value: u.id, label: u.name ?? u.email }));
  // Dotychczas przypisany zablokowany lub bez roli pracownika: zostaje na liście, żeby zapis go nie wyczyścił.
  for (const id of current) {
    if (!id || out.some((o) => o.value === id)) continue;
    const [u] = await db.select({ name: users.name, email: users.email }).from(users).where(eq(users.id, id));
    if (u) out.push({ value: id, label: `${u.name ?? u.email} (nieaktywny)` });
  }
  return out;
}
