import "server-only";
import type { Db } from "@/db/client";
import type { OrderFormOptions } from "@/app/(app)/zlecenia/order-fields";
import { clientOptions } from "./clients";
import { dictionaryOptions } from "./common";

export async function orderFormOptions(db: Db): Promise<OrderFormOptions> {
  const [clients, priority, purchaseType, goldColor, reviewStatus] = await Promise.all([
    clientOptions(db),
    dictionaryOptions(db, "priority"),
    dictionaryOptions(db, "purchase_type"),
    dictionaryOptions(db, "gold_color"),
    dictionaryOptions(db, "review_status"),
  ]);
  return { clients, priority, purchaseType, goldColor, reviewStatus };
}
