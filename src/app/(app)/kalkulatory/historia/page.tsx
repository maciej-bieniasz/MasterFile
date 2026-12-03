import { getDb } from "@/db/client";
import { DataTable, PageHeader } from "@/components/ui";
import { formatPln } from "@/lib/format";
import { requirePermission } from "@/server/auth/dal";
import { QUOTE_KINDS, recentQuotes } from "@/server/quotes";
import { seesClients } from "@/server/auth/policy";

export const metadata = { title: "Zapisane wyceny" };

/** Najważniejsza kwota wyceny do listy (cena brutto / wartość rynkowa / wypłata). */
function headline(result: unknown): string {
  if (Array.isArray(result)) {
    const strong = (result as [string, string, boolean?][]).find((r) => r[2]);
    return strong ? `${strong[0]}: ${strong[1]}` : "";
  }
  const r = result as { priceGross?: string };
  return r?.priceGross ? `Cena brutto: ${formatPln(r.priceGross)}` : "";
}

export default async function QuotesHistoryPage() {
  const user = await requirePermission("calculators.use");
  const { db } = await getDb();
  const rows = await recentQuotes(db, 200, { showClient: seesClients(user) });
  return (
    <>
      <PageHeader title="Zapisane wyceny" back={{ href: "/kalkulatory", label: "Kalkulatory" }} />
      <DataTable
        rows={rows}
        empty="Brak zapisanych wycen. Użyj przycisku „Policz i zapisz” w kalkulatorze."
        columns={[
          { key: "t", label: "Kiedy", render: (r) => r.q.createdAt.toLocaleString("pl-PL", { timeZone: "Europe/Warsaw" }) },
          { key: "k", label: "Kalkulator", render: (r) => QUOTE_KINDS[r.q.kind] ?? r.q.kind },
          ...(seesClients(user) ? [{ key: "c", label: "Klient", render: (r: (typeof rows)[number]) => r.client ?? "–" }] : []),
          { key: "w", label: "Wynik", render: (r) => headline(r.q.result) },
          { key: "u", label: "Kto", render: (r) => r.who ?? "–" },
        ]}
      />
    </>
  );
}
