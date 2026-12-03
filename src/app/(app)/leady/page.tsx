import { getDb } from "@/db/client";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, DataTable, FilterBar, FilterSelect, PageHeader, Pagination, SearchInput } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { LEAD_STATUS, options } from "@/lib/labels";
import { requirePermission } from "@/server/auth/dal";
import { can } from "@/server/auth/policy";
import { dictionaryLabels, dictionaryOptions, pageOf, PAGE_SIZE, str } from "@/server/common";
import { listLeads } from "@/server/services";
import { saveLeadAction } from "../serwis/actions";
import { LeadFields } from "./lead-fields";

export const metadata = { title: "Leady" };

export default async function LeadsPage({ searchParams }: PageProps<"/leady">) {
  const user = await requirePermission("clients.read");
  const sp = await searchParams;
  const f = { q: str(sp.q), status: str(sp.status), page: pageOf(sp) };
  const { db } = await getDb();
  const [{ rows, total }, channels, channelLabels] = await Promise.all([listLeads(db, f), dictionaryOptions(db, "lead_channel"), dictionaryLabels(db, "lead_channel")]);
  return (
    <>
      <PageHeader title="Leady (sales pipeline)" description="Zapytania przed zamówieniem. Lead zamienisz w klienta i zlecenie jednym kliknięciem." />
      <div className="grid gap-4 xl:grid-cols-[3fr_2fr]">
        <div>
          <FilterBar>
            <SearchInput defaultValue={f.q} placeholder="Imię, telefon, potrzeba" />
            <FilterSelect name="status" label="Status" defaultValue={f.status} options={options(LEAD_STATUS)} />
          </FilterBar>
          <DataTable
            rows={rows}
            rowHref={(l) => `/leady/${l.id}`}
            columns={[
              { key: "n", label: "Kto", render: (l) => l.name },
              { key: "k", label: "Kanał", render: (l) => (l.channel ? (channelLabels[l.channel] ?? l.channel) : "–") },
              { key: "p", label: "Potrzeba", render: (l) => <span className="line-clamp-2">{l.need ?? "–"}</span> },
              { key: "s", label: "Status", render: (l) => <Badge color={LEAD_STATUS[l.status as keyof typeof LEAD_STATUS]?.color ?? "gray"}>{LEAD_STATUS[l.status as keyof typeof LEAD_STATUS]?.label ?? l.status}</Badge> },
              { key: "d", label: "Dodany", render: (l) => formatDate(l.createdAt.toISOString()) },
            ]}
          />
          <Pagination page={f.page} pageSize={PAGE_SIZE} total={total} params={{ q: f.q, status: f.status }} />
        </div>
        {can(user.role, "clients.write") && (
          <Card title="Nowy lead">
            <ActionForm action={saveLeadAction.bind(null, null)} submitLabel="Dodaj">
              <LeadFields channels={channels} />
            </ActionForm>
          </Card>
        )}
      </div>
    </>
  );
}
