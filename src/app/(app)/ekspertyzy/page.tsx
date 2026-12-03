import { getDb } from "@/db/client";
import { ButtonLink, DataTable, FilterBar, PageHeader, Pagination, SearchInput } from "@/components/ui";
import { formatDate, formatPln } from "@/lib/format";
import { requirePermission } from "@/server/auth/dal";
import { can, seesClients } from "@/server/auth/policy";
import { pageOf, PAGE_SIZE, str } from "@/server/common";
import { listAppraisals, type AppraisalResultJson } from "@/server/services";

export const metadata = { title: "Ekspertyzy" };

export default async function AppraisalsPage({ searchParams }: PageProps<"/ekspertyzy">) {
  const user = await requirePermission("appraisals.read");
  const sp = await searchParams;
  const q = str(sp.q);
  const page = pageOf(sp);
  const { db } = await getDb();
  const { rows, total } = await listAppraisals(db, { q, page, showClient: seesClients(user) });
  return (
    <>
      <PageHeader
        title="Ekspertyzy"
        actions={can(user, "appraisals.write") && <ButtonLink href="/ekspertyzy/nowa" variant="primary">Nowa ekspertyza</ButtonLink>}
      />
      <FilterBar>
        <SearchInput defaultValue={q} placeholder="Numer, opis, klient" />
      </FilterBar>
      <DataTable
        rows={rows}
        rowHref={(r) => `/ekspertyzy/${r.a.id}`}
        columns={[
          { key: "n", label: "Numer", render: (r) => r.a.number },
          { key: "d", label: "Data", render: (r) => formatDate(r.a.appraisalDate) },
          ...(seesClients(user) ? [{ key: "c", label: "Klient", render: (r: (typeof rows)[number]) => r.client ?? "–" }] : []),
          { key: "i", label: "Wyrób", render: (r) => r.a.itemType ?? "–" },
          { key: "m", label: "Wartość rynkowa", align: "right", render: (r) => formatPln((r.a.result as AppraisalResultJson).marketValue) },
          { key: "f", label: "Na ekspertyzie", align: "right", render: (r) => formatPln(r.a.finalValue) },
          { key: "o", label: "Opłata", align: "right", render: (r) => formatPln(r.a.fee) },
        ]}
      />
      <Pagination page={page} pageSize={PAGE_SIZE} total={total} params={{ q }} />
    </>
  );
}
