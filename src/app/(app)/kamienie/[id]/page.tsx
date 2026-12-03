import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import { ActionForm } from "@/components/action-form";
import { AttachmentsCard } from "@/components/attachments";
import { AuditTrail } from "@/components/audit-trail";
import { DateField, FieldGrid, NumberField, SelectField, TextField } from "@/components/fields";
import { Badge, Card, DataTable, DefinitionList, PageHeader, Stat } from "@/components/ui";
import { STONE_CATEGORY_LABELS } from "@/domain/pricing";
import { formatDate, formatPln } from "@/lib/format";
import { STONE_LOCATION, STONE_PURPOSE } from "@/lib/labels";
import { requirePermission } from "@/server/auth/dal";
import { can, seesAllOrders, seesClients } from "@/server/auth/policy";
import { clientOptions } from "@/server/clients";
import { dictionaryOptions } from "@/server/common";
import { getStone } from "@/server/stones";
import { deleteSaleAction, deleteStoneAction, saveStoneAction, sellStoneAction } from "../actions";
import { StoneFields } from "../stone-fields";

export default async function StonePage({ params }: PageProps<"/kamienie/[id]">) {
  const user = await requirePermission("stones.read");
  const { id } = await params;
  const { db } = await getDb();
  const data = await getStone(db, id, { client: seesClients(user) });
  if (!data) notFound();
  const { s } = data;
  const write = can(user, "stones.write");
  const [clients, settlement] = await Promise.all([clientOptions(db, user), dictionaryOptions(db, "settlement_code")]);
  const title = s.description ?? ([s.shape, s.carat && `${s.carat} ct`].filter(Boolean).join(" ") || "Kamień");

  return (
    <>
      <PageHeader
        title={title}
        description={s.certificateNo ? `Certyfikat ${s.certificateNo}` : undefined}
        back={{ href: "/kamienie", label: "Magazyn" }}
        actions={
          <>
            <Badge color={STONE_LOCATION[s.location].color}>{STONE_LOCATION[s.location].label}</Badge>
            <Badge color={STONE_PURPOSE[s.purpose].color}>{STONE_PURPOSE[s.purpose].label}</Badge>
          </>
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Koszt PLN" value={s.clientOwned ? "kamień klienta" : formatPln(s.costPln)} />
        <Stat label="Rodzaj" value={STONE_CATEGORY_LABELS[s.kind]} />
        <Stat
          label="Zakup"
          value={data.purchase ? <Link className="underline" href={`/zakupy/${data.purchase.id}`}>{formatDate(data.purchase.purchaseDate)}</Link> : "–"}
          hint={data.supplier?.name}
        />
        <Stat
          label="Zlecenie"
          value={
            !data.order ? "–" : seesAllOrders(user) || data.order.ownerId === user.id || data.order.setterId === user.id ? (
              <Link className="underline" href={`/zlecenia/${data.order.id}`}>{data.order.number}</Link>
            ) : (
              data.order.number
            )
          }
        />
      </div>
      <div className="grid gap-4 xl:grid-cols-[3fr_2fr]">
        <div className="space-y-4">
          <Card title="Parametry">
            {write ? (
              <ActionForm action={saveStoneAction.bind(null, s.id)}>
                <StoneFields s={s} />
              </ActionForm>
            ) : (
              <DefinitionList
                items={[
                  ["Szlif", s.shape],
                  ["Masa", s.carat && `${s.carat} ct`],
                  ["Barwa / czystość", [s.color, s.clarity].filter(Boolean).join(" / ")],
                  ["Laboratorium", s.lab],
                ]}
              />
            )}
          </Card>
          <Card title="Sprzedaż">
            <DataTable
              rows={data.sales}
              empty="Kamień nie był sprzedany."
              columns={[
                { key: "d", label: "Data", render: (r) => formatDate(r.sale.saleDate) },
                ...(seesClients(user)
                  ? [{ key: "c", label: "Klient", render: (r: (typeof data.sales)[number]) => (r.client ? <Link className="underline" href={`/klienci/${r.client.id}`}>{r.client.name}</Link> : "–") }]
                  : []),
                { key: "r", label: "Przychód netto", align: "right", render: (r) => formatPln(r.sale.revenueNet) },
                { key: "p", label: "Zysk", align: "right", render: (r) => formatPln(r.sale.profit) },
                { key: "f", label: "Faktura", render: (r) => r.sale.invoiceNo ?? "–" },
                {
                  key: "x",
                  label: "",
                  render: (r) =>
                    write ? (
                      <form action={deleteSaleAction.bind(null, s.id, r.sale.id)}>
                        <button className="text-xs text-red-700 underline">cofnij</button>
                      </form>
                    ) : null,
                },
              ]}
            />
            {write && s.location !== "sold" && (
              <ActionForm action={sellStoneAction.bind(null, s.id)} submitLabel="Zapisz sprzedaż" className="mt-3 space-y-2">
                <FieldGrid cols={3}>
                  {clients && <SelectField label="Klient" name="clientId" options={clients} />}
                  <DateField label="Data sprzedaży" name="saleDate" hint="puste = dziś" />
                  <TextField label="Nr faktury" name="invoiceNo" />
                  <NumberField label="Przychód netto" name="revenueNet" suffix="zł" />
                  <NumberField label="…albo brutto" name="revenueGross" suffix="zł" />
                  <SelectField label="Kod rozliczenia" name="settlementCode" options={settlement} />
                </FieldGrid>
              </ActionForm>
            )}
          </Card>
        </div>
        <div className="space-y-4">
          <AttachmentsCard entityType="stone" entityId={s.id} files={data.files} canWrite={write} title="Certyfikat i zdjęcia" />
          {can(user, "audit.read") && <AuditTrail entityType="stone" entityId={s.id} />}
          {write && (
            <Card title="Usuwanie">
              <ActionForm action={deleteStoneAction.bind(null, s.id)} submitLabel="Usuń kamień" confirm="Usunąć kamień z magazynu?">
                <p className="text-xs text-stone-500">Zwalnia numer certyfikatu; wpis zostaje w historii zmian.</p>
              </ActionForm>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
