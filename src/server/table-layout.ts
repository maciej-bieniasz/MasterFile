import "server-only";
import { cookies } from "next/headers";
import { layoutCookie, parseLayout, type TableLayout } from "@/lib/table-layout";

/** Zapisany przez użytkownika układ kolumn tabeli (z ciasteczka); null = domyślny. */
export async function readTableLayout(id: string): Promise<TableLayout | null> {
  return parseLayout((await cookies()).get(layoutCookie(id))?.value);
}
