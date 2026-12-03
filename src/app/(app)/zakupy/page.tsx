import { getDb } from "@/db/client";
import { Badge, ButtonLink, DataTable, FilterBar, FilterSelect, PageHeader, Pagination, SearchInput } from "@/components/ui";
import { formatDate, formatNum, formatPln } from "@/lib/format";
import { DELIVERY_STATUS, PAYMENT_STATUS, options } from "@/lib/labels";
import { requirePermission } from "@/server/auth/dal";
import { can } from "@/server/auth/policy";
import { pageOf, PAGE_SIZE, str, supplierOptions } from "@/server/common";
import { listPurchases } from "@/server/stones";

export const metadata = { title: "Zakupy kamieni" };

export default async function PurchasesPage({ searchParams }: PageProps<"/zakupy">) {
  const user = await requirePermission("stones.read");
  const sp = await searchParams;
  const f = { q: str(sp.q), payment: str(sp.platnosc), delivery: str(sp.dostawa), supplier: str(sp.dostawca), page: pageOf(sp) };
  const { db } = await getDb();
  const [{ rows, total, cost }, suppliers] = await Promise.all([listPurchases(db, f), supplierOptions(db)]);

  return (
    <>
      <PageHeader
        title="Zakupy kamieni"
        description={`Koszt PLN w wybranym zakresie: ${formatPln(cost)}`}
        actions={
          <>
            {can(user.role, "export") && <ButtonLink href="/api/eksport/zakupy?format=xlsx">Eksport XLSX</ButtonLink>}
            {can(user.role, "stones.write") && <ButtonLink href="/zakupy/nowy" variant="primary">Nowy zakup</ButtonLink>}
          </>
        }
      />
      <FilterBar>
        <SearchInput defaultValue={f.q} placeholder="Nr zamówienia, opis, certyfikat" />
        <FilterSelect name="dostawca" label="Dostawca" defaultValue={f.supplier} options={suppliers} />
        <FilterSelect name="platnosc" label="Płatność" defaultValue={f.payment} options={options(PAYMENT_STATUS)} />
        <FilterSelect name="dostawa" label="Dostawa" defaultValue={f.delivery} options={options(DELIVERY_STATUS)} />
      </FilterBar>
      <DataTable
        rows={rows}
        rowHref={(r) => `/zakupy/${r.p.id}`}
        columns={[
          { key: "d", label: "Data", render: (r) => formatDate(r.p.purchaseDate) },
          { key: "s", label: "Dostawca", render: (r) => r.supplier ?? "–" },
          { key: "o", label: "Nr zamówienia", render: (r) => r.p.supplierOrderNo ?? "–" },
          {
            key: "k",
            label: "Kamienie",
            render: (r) => (
              <span className="text-xs">
                {r.stones.map((s) => s.description ?? [s.shape, s.carat && `${s.carat} ct`].filter(Boolean).join(" ")).join("; ") || "–"}
              </span>
            ),
          },
          { key: "c", label: "Cena", align: "right", render: (r) => `${formatNum(r.p.price)} ${r.p.currency}` },
          { key: "x", label: "Kurs", align: "right", render: (r) => formatNum(r.p.fxRate, 4) },
          { key: "pln", label: "Koszt PLN", align: "right", render: (r) => formatPln(r.p.costPln) },
          { key: "pay", label: "Płatność", render: (r) => (r.p.paymentStatus ? <Badge color={PAYMENT_STATUS[r.p.paymentStatus].color}>{PAYMENT_STATUS[r.p.paymentStatus].label}</Badge> : "–") },
          { key: "del", label: "Dostawa", render: (r) => (r.p.deliveryStatus ? <Badge color={DELIVERY_STATUS[r.p.deliveryStatus].color}>{DELIVERY_STATUS[r.p.deliveryStatus].label}</Badge> : "–") },
        ]}
      />
      <Pagination page={f.page} pageSize={PAGE_SIZE} total={total} params={{ q: f.q, platnosc: f.payment, dostawa: f.delivery, dostawca: f.supplier }} />
    </>
  );
}
