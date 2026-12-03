import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import { ActionForm } from "@/components/action-form";
import { AttachmentsCard } from "@/components/attachments";
import { AuditTrail } from "@/components/audit-trail";
import { DateField, FieldGrid, NumberField, SelectField, TextField } from "@/components/fields";
import { Badge, Card, DataTable, PageHeader, Stat } from "@/components/ui";
import { formatDate, formatNum, formatPln } from "@/lib/format";
import { COST_LINE_LABELS, PRODUCT_STATUS } from "@/lib/labels";
import { requirePermission } from "@/server/auth/dal";
import { can, seesClients } from "@/server/auth/policy";
import { clientOptions } from "@/server/clients";
import { productFormOptions } from "@/server/common";
import { getProduct, productCalc } from "@/server/products";
import { addProductCostAction, removeProductCostAction, saveProductAction, sellProductAction } from "../actions";
import { ProductFields } from "../product-fields";

const PRODUCT_COSTS = ["main_stone", "side_stones", "design", "casting", "finishing", "warranty", "other"].map((v) => ({
  value: v,
  label: v === "finishing" ? "Wykonanie" : COST_LINE_LABELS[v],
}));

export default async function ProductPage({ params }: PageProps<"/produkty/[id]">) {
  const user = await requirePermission("products.read");
  const { id } = await params;
  const { db } = await getDb();
  const data = await getProduct(db, id, { client: seesClients(user) });
  if (!data) notFound();
  const { p } = data;
  const write = can(user, "products.write");
  const money = can(user, "orders.finance");
  const [opts, clients] = await Promise.all([productFormOptions(db), clientOptions(db, user)]);
  const [saved, now] = await Promise.all([productCalc(db, p).catch(() => null), productCalc(db, p, { current: true }).catch(() => null)]);

  return (
    <>
      <PageHeader
        title={p.name}
        description={[p.sku, p.marketingName].filter(Boolean).join(" · ")}
        back={{ href: "/produkty", label: "Biżuteria" }}
        actions={<Badge color={PRODUCT_STATUS[p.status].color}>{PRODUCT_STATUS[p.status].label}</Badge>}
      />
      {money && saved && (
        <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
          <Stat label="Koszt netto" value={formatPln(saved.costNet.toFixed(2))} hint={`złoto ${formatPln(saved.goldCost.toFixed(2))}`} />
          <Stat label="Cena sprzedaży brutto" value={formatPln(p.salePriceGross)} />
          <Stat label="Sugerowana (wg marży)" value={formatPln(saved.suggestedPriceGross?.toFixed(0))} />
          <Stat label="Marża rzeczywista" value={saved.actualMultiplier ? `× ${formatNum(saved.actualMultiplier.toString(), 2)}` : "–"} />
          <Stat label="Zysk netto" value={formatPln(saved.profitNet?.toFixed(2))} />
        </div>
      )}
      {money && saved && now && !now.costNet.eq(saved.costNet) && (
        <p className="mb-4 rounded bg-amber-50 p-2 text-sm text-amber-900">
          Przy bieżącej cenie złota koszt wynosi {formatPln(now.costNet.toFixed(2))} (sugerowana cena {formatPln(now.suggestedPriceGross?.toFixed(0))}).{" "}
          <Link href="/produkty/przelicz" className="underline">Przelicz produkty</Link>
        </p>
      )}
      <div className="grid gap-4 xl:grid-cols-[3fr_2fr]">
        <Card title="Dane produktu">
          <ActionForm action={saveProductAction.bind(null, p.id)} hideSubmit={!write}>
            <ProductFields p={p} opts={opts} />
          </ActionForm>
        </Card>
        <div className="space-y-4">
          {money && (
            <Card title="Koszty (poza złotem)">
              <DataTable
                rows={data.lines}
                empty="Brak kosztów."
                columns={[
                  { key: "t", label: "Pozycja", render: (l) => PRODUCT_COSTS.find((x) => x.value === l.type)?.label ?? l.type },
                  { key: "d", label: "Opis", render: (l) => l.description ?? "–" },
                  { key: "a", label: "Netto", align: "right", render: (l) => formatPln(l.amountNet) },
                  {
                    key: "x",
                    label: "",
                    render: (l) =>
                      write ? (
                        <form action={removeProductCostAction.bind(null, p.id, l.id)}>
                          <button className="text-xs text-red-700 underline">usuń</button>
                        </form>
                      ) : null,
                  },
                ]}
              />
              {write && (
                <ActionForm action={addProductCostAction.bind(null, p.id)} submitLabel="Dodaj koszt" className="mt-3 space-y-2">
                  <FieldGrid cols={3}>
                    <SelectField label="Rodzaj" name="type" options={PRODUCT_COSTS} allowEmpty={false} />
                    <NumberField label="Kwota netto PLN" name="amount" required />
                    <TextField label="Opis" name="description" />
                  </FieldGrid>
                </ActionForm>
              )}
            </Card>
          )}
          <Card title="Historia cen">
            <ul className="space-y-1 text-sm">
              {data.history.map((h) => (
                <li key={h.id}>
                  {formatDate(h.validFrom)} · {formatPln(h.priceGross)} <span className="text-xs text-stone-500">{h.reason}</span>
                </li>
              ))}
              {data.history.length === 0 && <li className="text-stone-500">Brak.</li>}
            </ul>
          </Card>
          {write && p.status !== "sold" && (
            <Card title="Sprzedaż">
              <ActionForm action={sellProductAction.bind(null, p.id)} submitLabel="Oznacz jako sprzedane">
                <FieldGrid cols={2}>
                  {clients && <SelectField label="Klient" name="clientId" options={clients} />}
                  <DateField label="Data" name="soldAt" hint="puste = dziś" />
                  <NumberField label="Cena sprzedaży brutto" name="salePriceGross" defaultValue={p.salePriceGross} suffix="zł" />
                </FieldGrid>
              </ActionForm>
            </Card>
          )}
          {p.status === "sold" && (
            <Card title="Sprzedaż">
              <p className="text-sm">
                {formatDate(p.soldAt)} ·{" "}
                {seesClients(user) && <>{data.buyer ? <Link className="underline" href={`/klienci/${data.buyer.id}`}>{data.buyer.name}</Link> : "klient nieznany"} ·{" "}</>}
                {formatPln(p.salePriceGross)}
              </p>
            </Card>
          )}
          <AttachmentsCard entityType="product" entityId={p.id} files={data.files} canWrite={write} title="Zdjęcia" />
          {can(user, "audit.read") && <AuditTrail entityType="product" entityId={p.id} />}
        </div>
      </div>
    </>
  );
}
