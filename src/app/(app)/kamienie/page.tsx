import { getDb } from "@/db/client";
import { Badge, ButtonLink, DataTable, FilterBar, FilterSelect, PageHeader, Pagination, SearchInput } from "@/components/ui";
import { STONE_CATEGORIES, STONE_CATEGORY_LABELS } from "@/domain/pricing";
import { formatDate, formatNum, formatPln } from "@/lib/format";
import { STONE_LOCATION, STONE_PURPOSE, options } from "@/lib/labels";
import { requirePermission } from "@/server/auth/dal";
import { can } from "@/server/auth/policy";
import { pageOf, PAGE_SIZE, str } from "@/server/common";
import { listStones } from "@/server/stones";

export const metadata = { title: "Magazyn kamieni" };

export default async function StonesPage({ searchParams }: PageProps<"/kamienie">) {
  const user = await requirePermission("stones.read");
  const sp = await searchParams;
  const f = {
    q: str(sp.q),
    location: str(sp.lokalizacja),
    purpose: str(sp.przeznaczenie),
    kind: str(sp.rodzaj),
    free: str(sp.wolne) === "1",
    page: pageOf(sp),
  };
  const { db } = await getDb();
  const { rows, total, value } = await listStones(db, f);
  return (
    <>
      <PageHeader
        title="Magazyn kamieni"
        description={`Wartość (koszt) w wybranym zakresie: ${formatPln(value)}`}
        actions={
          <>
            {can(user.role, "export") && <ButtonLink href="/api/eksport/kamienie?format=xlsx">Eksport XLSX</ButtonLink>}
            {can(user.role, "stones.write") && <ButtonLink href="/kamienie/nowy">Kamień spoza zakupu</ButtonLink>}
          </>
        }
      />
      <FilterBar>
        <SearchInput defaultValue={f.q} placeholder="Opis, certyfikat, szlif" />
        <FilterSelect name="lokalizacja" label="Lokalizacja" defaultValue={f.location} options={options(STONE_LOCATION)} />
        <FilterSelect name="przeznaczenie" label="Przeznaczenie" defaultValue={f.purpose} options={options(STONE_PURPOSE)} />
        <FilterSelect name="rodzaj" label="Rodzaj" defaultValue={f.kind} options={STONE_CATEGORIES.map((c) => ({ value: c, label: STONE_CATEGORY_LABELS[c] }))} />
        <label className="flex items-center gap-1.5 pb-2 text-sm">
          <input type="checkbox" name="wolne" value="1" defaultChecked={f.free} /> nieprzypisane do zlecenia
        </label>
      </FilterBar>
      <DataTable
        rows={rows}
        rowHref={(r) => `/kamienie/${r.s.id}`}
        columns={[
          { key: "d", label: "Kamień", render: (r) => r.s.description ?? ([r.s.shape, r.s.carat && `${r.s.carat} ct`].filter(Boolean).join(" ") || "kamień") },
          { key: "ct", label: "ct", align: "right", render: (r) => formatNum(r.s.carat, 2) },
          { key: "c", label: "Certyfikat", render: (r) => r.s.certificateNo ?? "–" },
          { key: "k", label: "Rodzaj", render: (r) => STONE_CATEGORY_LABELS[r.s.kind] },
          { key: "l", label: "Lokalizacja", render: (r) => <Badge color={STONE_LOCATION[r.s.location].color}>{STONE_LOCATION[r.s.location].label}</Badge> },
          { key: "p", label: "Przeznaczenie", render: (r) => <Badge color={STONE_PURPOSE[r.s.purpose].color}>{STONE_PURPOSE[r.s.purpose].label}</Badge> },
          { key: "o", label: "Zlecenie", render: (r) => r.order ?? "–" },
          { key: "z", label: "Zakup", render: (r) => (r.purchaseDate ? `${formatDate(r.purchaseDate)} · ${r.supplier ?? ""}` : "–") },
          { key: "v", label: "Koszt PLN", align: "right", render: (r) => (r.s.clientOwned ? "klienta" : formatPln(r.s.costPln)) },
        ]}
      />
      <Pagination page={f.page} pageSize={PAGE_SIZE} total={total} params={{ q: f.q, lokalizacja: f.location, przeznaczenie: f.purpose, rodzaj: f.kind, wolne: f.free ? "1" : undefined }} />
    </>
  );
}
