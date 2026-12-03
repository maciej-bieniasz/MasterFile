import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import { ActionForm } from "@/components/action-form";
import { AttachmentsCard } from "@/components/attachments";
import { AuditTrail } from "@/components/audit-trail";
import { Badge, Button, Card, DataTable, PageHeader, Stat } from "@/components/ui";
import { formatDate, formatNum, formatPln } from "@/lib/format";
import { STONE_LOCATION, STONE_PURPOSE } from "@/lib/labels";
import { requirePermission } from "@/server/auth/dal";
import { can } from "@/server/auth/policy";
import { dictionaryOptions, supplierOptions } from "@/server/common";
import { getPurchase } from "@/server/stones";
import { addStoneToPurchaseAction, deletePurchaseAction, reallocateAction, savePurchaseAction } from "../../kamienie/actions";
import { StoneFields } from "../../kamienie/stone-fields";
import { PurchaseFields } from "../purchase-fields";
import { dec } from "@/domain/decimal";

export default async function PurchasePage({ params }: PageProps<"/zakupy/[id]">) {
  const user = await requirePermission("stones.read");
  const { id } = await params;
  const { db } = await getDb();
  const data = await getPurchase(db, id);
  if (!data) notFound();
  const { p } = data;
  const write = can(user.role, "stones.write");
  const [suppliers, settlement] = await Promise.all([supplierOptions(db), dictionaryOptions(db, "settlement_code")]);

  return (
    <>
      <PageHeader title={`Zakup ${p.supplierOrderNo ?? formatDate(p.purchaseDate)}`} description={data.supplier?.name} back={{ href: "/zakupy", label: "Zakupy" }} />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Cena + wysyłka" value={`${formatNum(dec(p.price).plus(dec(p.shippingFee)).toFixed(2))} ${p.currency}`} />
        <Stat label="Kurs" value={formatNum(p.fxRate, 4)} hint={p.fxSource === "NBP" ? "NBP" : p.fxSource === "manual" ? "ręczny" : "import"} />
        <Stat label="Koszt PLN" value={formatPln(p.costPln)} />
        <Stat label="Kamieni" value={data.stones.length} />
      </div>
      <div className="grid gap-4 xl:grid-cols-[3fr_2fr]">
        <div className="space-y-4">
          <Card title="Kamienie w zakupie" actions={write && data.stones.length > 1 ? (
            <form action={reallocateAction.bind(null, p.id)}><Button variant="secondary">Rozdziel koszt wg masy</Button></form>
          ) : null}>
            <DataTable
              rows={data.stones}
              rowHref={(s) => `/kamienie/${s.id}`}
              columns={[
                { key: "d", label: "Kamień", render: (s) => s.description ?? ([s.shape, s.carat && `${s.carat} ct`].filter(Boolean).join(" ") || "kamień") },
                { key: "c", label: "Certyfikat", render: (s) => s.certificateNo ?? "–" },
                { key: "p", label: "Przeznaczenie", render: (s) => <Badge color={STONE_PURPOSE[s.purpose].color}>{STONE_PURPOSE[s.purpose].label}</Badge> },
                { key: "l", label: "Lokalizacja", render: (s) => <Badge color={STONE_LOCATION[s.location].color}>{STONE_LOCATION[s.location].label}</Badge> },
                { key: "k", label: "Koszt PLN", align: "right", render: (s) => formatPln(s.costPln) },
              ]}
            />
            {write && (
              <details className="mt-3">
                <summary className="cursor-pointer text-sm underline">Dodaj kolejny kamień do tego zakupu</summary>
                <ActionForm action={addStoneToPurchaseAction.bind(null, p.id)} submitLabel="Dodaj kamień" className="mt-2 space-y-3">
                  <StoneFields />
                </ActionForm>
              </details>
            )}
          </Card>
          <Card title="Dane zakupu">
            <ActionForm action={savePurchaseAction.bind(null, p.id)} hideSubmit={!write}>
              <PurchaseFields p={p} suppliers={suppliers} settlement={settlement} />
            </ActionForm>
          </Card>
        </div>
        <div className="space-y-4">
          <AttachmentsCard entityType="purchase" entityId={p.id} files={data.files} canWrite={write} title="Proformy, faktury, zdjęcia" />
          {can(user.role, "audit.read") && <AuditTrail entityType="purchase" entityId={p.id} />}
          {write && (
            <Card title="Usuwanie">
              <ActionForm action={deletePurchaseAction.bind(null, p.id)} submitLabel="Usuń zakup" confirm="Usunąć zakup razem z jego kamieniami?">
                <p className="text-xs text-stone-500">Usuwa zakup i kamienie z magazynu (wpis zostaje w historii zmian).</p>
              </ActionForm>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
