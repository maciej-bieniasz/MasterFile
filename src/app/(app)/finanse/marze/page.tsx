import { getDb } from "@/db/client";
import { Card, DataTable, FilterBar, PageHeader, Stat } from "@/components/ui";
import { dec, sum } from "@/domain/decimal";
import { formatDate, formatPct, formatPln } from "@/lib/format";
import { requirePermission } from "@/server/auth/dal";
import { str } from "@/server/common";
import { marginReport } from "@/server/finance";
import { seesClients } from "@/server/auth/policy";

export const metadata = { title: "Raport marż" };

export default async function MarginReportPage({ searchParams }: PageProps<"/finanse/marze">) {
  const user = await requirePermission("finance.read");
  const sp = await searchParams;
  const year = new Date().getFullYear();
  const from = str(sp.od) ?? `${year}-01-01`;
  const to = str(sp.do) ?? `${year + 1}-01-01`;
  const { db } = await getDb();
  const { orders, bySupplier, skus } = await marginReport(db, from, to, { showClient: seesClients(user) });
  const withRev = orders.filter((o) => o.o.revenueNet !== null);
  const rev = sum(...withRev.map((o) => o.o.revenueNet!));
  const gp = sum(...withRev.map((o) => o.o.grossProfit ?? 0));
  const lowMargin = withRev.filter((o) => o.o.grossMargin !== null && Number(o.o.grossMargin) < 0.25);

  return (
    <>
      <PageHeader title="Raport marż" description="Marża per zlecenie, per dostawca kamieni i per SKU w wybranym okresie." />
      <FilterBar>
        <label className="flex flex-col text-xs text-stone-500">
          Od
          <input type="date" name="od" defaultValue={from} className="rounded border border-line bg-white px-2 py-1.5 text-sm text-stone-900" />
        </label>
        <label className="flex flex-col text-xs text-stone-500">
          Do (bez)
          <input type="date" name="do" defaultValue={to} className="rounded border border-line bg-white px-2 py-1.5 text-sm text-stone-900" />
        </label>
      </FilterBar>
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Zlecenia z przychodem" value={withRev.length} hint={`z ${orders.length}`} />
        <Stat label="Przychód netto (zlecenia)" value={formatPln(rev.toFixed(2))} />
        <Stat label="Zysk brutto (zlecenia)" value={formatPln(gp.toFixed(2))} />
        <Stat label="Średnia marża" value={rev.isZero() ? "–" : formatPct(gp.div(rev).toString())} hint={`${lowMargin.length} zleceń poniżej 25%`} />
      </div>
      <div className="space-y-4">
        <Card title="Zlecenia pracowni">
          <DataTable
            rows={orders}
            rowHref={(r) => `/zlecenia/${r.o.id}`}
            columns={[
              { key: "n", label: "Zlecenie", render: (r) => r.o.number },
              ...(seesClients(user) ? [{ key: "c", label: "Klient", render: (r: (typeof orders)[number]) => r.client ?? "–" }] : []),
              { key: "d", label: "Realizacja", render: (r) => formatDate(r.o.completedAt ?? r.o.orderDate) },
              { key: "r", label: "Przychód", align: "right", render: (r) => formatPln(r.o.revenueNet) },
              { key: "k", label: "Koszt", align: "right", render: (r) => formatPln(r.o.totalCostNet) },
              { key: "g", label: "GP", align: "right", render: (r) => formatPln(r.o.grossProfit) },
              {
                key: "m",
                label: "GM%",
                align: "right",
                render: (r) => <span className={r.o.grossMargin !== null && Number(r.o.grossMargin) < 0.25 ? "font-medium text-red-700" : ""}>{formatPct(r.o.grossMargin)}</span>,
              },
            ]}
          />
        </Card>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Sprzedaż kamieni wg dostawcy">
            <DataTable
              rows={bySupplier}
              columns={[
                { key: "s", label: "Dostawca", render: (r) => r.supplier },
                { key: "n", label: "Szt.", align: "right", render: (r) => r.n },
                { key: "r", label: "Przychód", align: "right", render: (r) => formatPln(r.revenue) },
                { key: "p", label: "Zysk", align: "right", render: (r) => formatPln(r.profit) },
                { key: "m", label: "Marża", align: "right", render: (r) => (Number(r.revenue) ? formatPct(dec(r.profit).div(r.revenue).toString()) : "–") },
              ]}
            />
          </Card>
          <Card title="Sprzedana biżuteria (SKU)">
            <DataTable
              rows={skus}
              rowHref={(p) => `/produkty/${p.id}`}
              columns={[
                { key: "n", label: "Produkt", render: (p) => p.name },
                { key: "d", label: "Sprzedany", render: (p) => formatDate(p.soldAt) },
                { key: "r", label: "Netto", align: "right", render: (p) => (p.salePriceGross ? formatPln(dec(p.salePriceGross).div("1.23").toFixed(2)) : "–") },
                { key: "k", label: "Koszt", align: "right", render: (p) => formatPln(p.totalCostNet) },
                {
                  key: "m",
                  label: "Marża",
                  align: "right",
                  render: (p) => (p.salePriceGross && p.totalCostNet ? formatPct(dec(p.salePriceGross).div("1.23").minus(p.totalCostNet).div(dec(p.salePriceGross).div("1.23")).toString()) : "–"),
                },
              ]}
            />
          </Card>
        </div>
      </div>
    </>
  );
}
