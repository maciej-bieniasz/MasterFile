import "server-only";
import type { Db } from "@/db/client";
import type { OrderFormOptions } from "@/app/(app)/zlecenia/order-fields";
import { clientOptions } from "./clients";
import { dictionaryOptions } from "./common";
import { ownerOptions } from "./order-access";
import { seesAllOrders, seesClients, type Subject } from "./auth/policy";

/** Opcje formularza zlecenia: klienci tylko z „Klienci i leady”, projektant/setter tylko przy „Zlecenia – wszystkie”. */
export async function orderFormOptions(db: Db, user: Subject, opts: { currentOwnerId?: string | null; currentSetterId?: string | null } = {}): Promise<OrderFormOptions> {
  const [clients, priority, purchaseType, goldColor, reviewStatus, owners] = await Promise.all([
    clientOptions(db, user).then((o) => o ?? undefined),
    dictionaryOptions(db, "priority"),
    dictionaryOptions(db, "purchase_type"),
    dictionaryOptions(db, "gold_color"),
    dictionaryOptions(db, "review_status"),
    seesAllOrders(user) ? ownerOptions(db, opts.currentOwnerId, opts.currentSetterId) : undefined,
  ]);
  // Typ zakupu i opinia opisują klienta: tylko z „Klienci i leady” (bez nich pola znikają z formularza).
  const profile = seesClients(user);
  return { clients, priority, purchaseType: profile ? purchaseType : undefined, goldColor, reviewStatus: profile ? reviewStatus : undefined, owners };
}
