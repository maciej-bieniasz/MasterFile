import "server-only";
import type { Db } from "@/db/client";
import type { OrderFormOptions } from "@/app/(app)/zlecenia/order-fields";
import { clientOptions } from "./clients";
import { dictionaryOptions } from "./common";
import { ownerOptions } from "./order-access";
import { seesAllOrders, type Subject } from "./auth/policy";

/** Opcje formularza zlecenia: klienci tylko z „Klienci i leady”, opiekunowie tylko przy „Zlecenia – wszystkie”. */
export async function orderFormOptions(db: Db, user: Subject, opts: { currentOwnerId?: string | null } = {}): Promise<OrderFormOptions> {
  const [clients, priority, purchaseType, goldColor, reviewStatus, owners] = await Promise.all([
    clientOptions(db, user).then((o) => o ?? undefined),
    dictionaryOptions(db, "priority"),
    dictionaryOptions(db, "purchase_type"),
    dictionaryOptions(db, "gold_color"),
    dictionaryOptions(db, "review_status"),
    seesAllOrders(user) ? ownerOptions(db, opts.currentOwnerId) : undefined,
  ]);
  return { clients, priority, purchaseType, goldColor, reviewStatus, owners };
}
