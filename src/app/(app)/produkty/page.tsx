import { getDb } from "@/db/client";
import { Badge, ButtonLink, DataTable, FilterBar, FilterSelect, PageHeader, Pagination, SearchInput } from "@/components/ui";
import { formatNum, formatPln } from "@/lib/format";
import { PRODUCT_STATUS, options } from "@/lib/labels";
import { requirePermission } from "@/server/auth/dal";
import { can } from "@/server/auth/policy";
import { dictionaryLabels, pageOf, PAGE_SIZE, productFormOptions, str } from "@/server/common";
import { listProducts } from "@/server/products";

export const metadata = { title: "Biżuteria na sprzedaż" };

export default async function ProductsPage({ searchParams }: PageProps<"/produkty">) {
  const user = await requirePermission("products.read");
  const sp = await searchParams;
  const f = { q: str(sp.q), status: str(sp.status), collection: str(sp.kolekcja), tier: str(sp.polka), page: pageOf(sp) };
  const { db } = await getDb();
  const [{ rows, total }, opts, collections] = await Promise.all([listProducts(db, f), productFormOptions(db), dictionaryLabels(db, "collection")]);
  const money = can(user.role, "orders.finance");

  return (
    <>
      <PageHeader
        title="Biżuteria na sprzedaż"
        actions={
          <>
            {can(user.role, "products.write") && <ButtonLink href="/produkty/przelicz">Przelicz wg ceny złota</ButtonLink>}
            {can(user.role, "export") && <ButtonLink href="/api/eksport/produkty?format=xlsx">Eksport XLSX</ButtonLink>}
            {can(user.role, "products.write") && <ButtonLink href="/produkty/nowy" variant="primary">Nowy produkt</ButtonLink>}
          </>
        }
      />
      <FilterBar>
        <SearchInput defaultValue={f.q} placeholder="Nazwa, SKU" />
        <FilterSelect name="status" label="Status" defaultValue={f.status} options={options(PRODUCT_STATUS)} />
        <FilterSelect name="kolekcja" label="Kolekcja" defaultValue={f.collection} options={opts.collection} />
        <FilterSelect name="polka" label="Półka" defaultValue={f.tier} options={opts.tier} />
      </FilterBar>
      <DataTable
        rows={rows}
        rowHref={(p) => `/produkty/${p.id}`}
        columns={[
          { key: "n", label: "Nazwa", render: (p) => p.name },
          { key: "s", label: "SKU", render: (p) => p.sku ?? "–" },
          { key: "c", label: "Kolekcja", render: (p) => (p.collection ? (collections[p.collection] ?? p.collection) : "–") },
          { key: "g", label: "Złoto", align: "right", render: (p) => [p.gold585Grams && `${formatNum(p.gold585Grams)} g 585`, p.gold750Grams && `${formatNum(p.gold750Grams)} g 750`].filter(Boolean).join(", ") || "–" },
          { key: "st", label: "Status", render: (p) => <Badge color={PRODUCT_STATUS[p.status].color}>{PRODUCT_STATUS[p.status].label}</Badge> },
          { key: "w", label: "www", render: (p) => (p.onWebsite ? "tak" : "–") },
          ...(money ? [{ key: "k", label: "Koszt netto", align: "right" as const, render: (p: (typeof rows)[number]) => formatPln(p.totalCostNet) }] : []),
          { key: "p", label: "Cena brutto", align: "right", render: (p) => formatPln(p.salePriceGross) },
        ]}
      />
      <Pagination page={f.page} pageSize={PAGE_SIZE} total={total} params={{ q: f.q, status: f.status, kolekcja: f.collection, polka: f.tier }} />
    </>
  );
}
