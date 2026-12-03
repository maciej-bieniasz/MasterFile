import { getDb } from "@/db/client";
import { ButtonLink, DataTable, PageHeader, Pagination, Stat } from "@/components/ui";
import { formatDate, formatNum, formatPct, formatPln } from "@/lib/format";
import { requirePermission } from "@/server/auth/dal";
import { pageOf, PAGE_SIZE } from "@/server/common";
import { listBuybacks } from "@/server/services";
import { seesClients } from "@/server/auth/policy";

export const metadata = { title: "Skup złota" };

export default async function BuybacksPage({ searchParams }: PageProps<"/skup">) {
  const user = await requirePermission("service.read");
  const page = pageOf(await searchParams);
  const { db } = await getDb();
  const { rows, total, paid, grams } = await listBuybacks(db, page, { showClient: seesClients(user) });
  return (
    <>
      <PageHeader title="Skup złota – rejestr transakcji" actions={<ButtonLink href="/kalkulatory/skup" variant="primary">Nowy skup (kalkulator)</ButtonLink>} />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3">
        <Stat label="Transakcji" value={total} />
        <Stat label="Czyste złoto łącznie" value={`${formatNum(grams, 2)} g`} />
        <Stat label="Wypłacono łącznie" value={formatPln(paid)} />
      </div>
      <DataTable
        rows={rows}
        columns={[
          { key: "d", label: "Data", render: (r) => formatDate(r.b.buybackDate) },
          ...(seesClients(user) ? [{ key: "c", label: "Klient", render: (r: (typeof rows)[number]) => r.client ?? "–" }] : []),
          { key: "l", label: "Pozycje", render: (r) => r.b.lines.map((l) => `${formatNum(l.grams)} g ${l.fineness}`).join(", ") },
          { key: "f", label: "Czyste złoto", align: "right", render: (r) => `${formatNum(r.b.fineGrams, 3)} g` },
          { key: "p", label: "Cena 999/g", align: "right", render: (r) => formatPln(r.b.pricePerGram) },
          { key: "r", label: "Współczynnik", align: "right", render: (r) => formatPct(r.b.buyRatio) },
          { key: "t", label: "Wypłacono", align: "right", render: (r) => formatPln(r.b.totalPaid) },
        ]}
      />
      <Pagination page={page} pageSize={PAGE_SIZE} total={total} params={{}} />
    </>
  );
}
