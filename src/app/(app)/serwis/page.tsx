import { getDb } from "@/db/client";
import { Badge, ButtonLink, DataTable, FilterBar, FilterSelect, PageHeader, Pagination, SearchInput } from "@/components/ui";
import { formatDate, formatPln } from "@/lib/format";
import { TICKET_STATUS, options } from "@/lib/labels";
import { requirePermission } from "@/server/auth/dal";
import { can, seesClients } from "@/server/auth/policy";
import { dictionaryLabels, dictionaryOptions, pageOf, PAGE_SIZE, str } from "@/server/common";
import { listTickets } from "@/server/services";

export const metadata = { title: "Serwis" };

export default async function ServicePage({ searchParams }: PageProps<"/serwis">) {
  const user = await requirePermission("service.read");
  const sp = await searchParams;
  const f = { q: str(sp.q), status: str(sp.status), type: str(sp.typ), page: pageOf(sp) };
  const { db } = await getDb();
  const [{ rows, total }, types, typeLabels] = await Promise.all([listTickets(db, { ...f, showClient: seesClients(user) }), dictionaryOptions(db, "service_type"), dictionaryLabels(db, "service_type")]);
  return (
    <>
      <PageHeader title="Zlecenia serwisowe" actions={can(user, "service.write") && <ButtonLink href="/serwis/nowe" variant="primary">Nowe zlecenie serwisowe</ButtonLink>} />
      <FilterBar>
        <SearchInput defaultValue={f.q} placeholder="Przedmiot, klient, uwagi" />
        <FilterSelect name="status" label="Status" defaultValue={f.status} options={options(TICKET_STATUS)} />
        <FilterSelect name="typ" label="Typ" defaultValue={f.type} options={types} />
      </FilterBar>
      <DataTable
        rows={rows}
        rowHref={(r) => `/serwis/${r.t.id}`}
        columns={[
          { key: "d", label: "Przyjęte", render: (r) => formatDate(r.t.receivedAt) },
          ...(seesClients(user) ? [{ key: "c", label: "Klient", render: (r: (typeof rows)[number]) => r.client ?? "–" }] : []),
          { key: "t", label: "Typ", render: (r) => typeLabels[r.t.serviceType] ?? r.t.serviceType },
          { key: "i", label: "Przedmiot", render: (r) => r.t.item ?? "–" },
          { key: "s", label: "Status", render: (r) => <Badge color={TICKET_STATUS[r.t.status].color}>{TICKET_STATUS[r.t.status].label}</Badge> },
          { key: "dl", label: "Termin", render: (r) => formatDate(r.t.deadline) },
          { key: "r", label: "Przychód netto", align: "right", render: (r) => formatPln(r.t.revenueNet) },
        ]}
      />
      <Pagination page={f.page} pageSize={PAGE_SIZE} total={total} params={{ q: f.q, status: f.status, typ: f.type }} />
    </>
  );
}
