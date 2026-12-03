import { getDb } from "@/db/client";
import { Badge, ButtonLink, DataTable, FilterBar, FilterSelect, PageHeader, Pagination, SearchInput } from "@/components/ui";
import { formatPln } from "@/lib/format";
import { requirePermission } from "@/server/auth/dal";
import { can } from "@/server/auth/policy";
import { listClients } from "@/server/clients";
import { pageOf, PAGE_SIZE, str } from "@/server/common";
import { ordersOwnerFilter } from "@/server/order-access";

export const metadata = { title: "Klienci" };

export default async function ClientsPage({ searchParams }: PageProps<"/klienci">) {
  const user = await requirePermission("clients.read");
  const sp = await searchParams;
  const q = str(sp.q);
  const type = str(sp.typ);
  const page = pageOf(sp);
  const { db } = await getDb();
  const { rows, total } = await listClients(db, { q, type, page, ordersOwner: ordersOwnerFilter(user) });
  const showMoney = can(user, "orders.finance");

  return (
    <>
      <PageHeader
        title="Klienci"
        actions={
          <>
            {can(user, "export") && <ButtonLink href={`/api/eksport/klienci?format=xlsx${q ? `&q=${encodeURIComponent(q)}` : ""}`}>Eksport XLSX</ButtonLink>}
            {can(user, "clients.write") && (
              <ButtonLink href="/klienci/nowy" variant="primary">
                Nowy klient
              </ButtonLink>
            )}
          </>
        }
      />
      <FilterBar>
        <SearchInput defaultValue={q} placeholder="Nazwa, e-mail, telefon, NIP" />
        <FilterSelect name="typ" label="Typ" defaultValue={type} options={[{ value: "b2c", label: "B2C" }, { value: "b2b", label: "B2B" }]} />
      </FilterBar>
      <DataTable
        rows={rows}
        rowHref={(r) => `/klienci/${r.client.id}`}
        columns={[
          { key: "name", label: "Klient", render: (r) => r.client.name },
          { key: "type", label: "Typ", render: (r) => <Badge color={r.client.type === "b2b" ? "violet" : "gray"}>{r.client.type.toUpperCase()}</Badge> },
          { key: "email", label: "E-mail", render: (r) => r.client.email ?? "–" },
          { key: "phone", label: "Telefon", render: (r) => r.client.phone ?? "–" },
          { key: "orders", label: "Zlecenia", align: "right", render: (r) => r.orders ?? 0 },
          ...(showMoney ? [{ key: "rev", label: "Przychód netto (zlecenia)", align: "right" as const, render: (r: (typeof rows)[number]) => formatPln(r.revenue ?? 0) }] : []),
        ]}
      />
      <Pagination page={page} pageSize={PAGE_SIZE} total={total} params={{ q, typ: type }} />
    </>
  );
}
