import "server-only";
import type { Db } from "@/db/client";
import type { OrderFormOptions } from "@/app/(app)/zlecenia/order-fields";
import { clientOptions } from "./clients";
import { dictionaryOptions } from "./common";
import { ownerOptions } from "./order-access";

/** clients: false – bez listy klientów (pracownik bez dostępu do danych klientów). */
export async function orderFormOptions(db: Db, opts: { owners?: boolean; currentOwnerId?: string | null; clients?: boolean } = {}): Promise<OrderFormOptions> {
  const [clients, priority, purchaseType, goldColor, reviewStatus, owners] = await Promise.all([
    opts.clients === false ? undefined : clientOptions(db),
    dictionaryOptions(db, "priority"),
    dictionaryOptions(db, "purchase_type"),
    dictionaryOptions(db, "gold_color"),
    dictionaryOptions(db, "review_status"),
    opts.owners ? ownerOptions(db, opts.currentOwnerId) : undefined,
  ]);
  return { clients, priority, purchaseType, goldColor, reviewStatus, owners };
}
