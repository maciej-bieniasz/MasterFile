import { notFound } from "next/navigation";
import Link from "next/link";
import { getDb } from "@/db/client";
import { ActionForm } from "@/components/action-form";
import { Badge, ButtonLink, Card, DataTable, PageHeader, Stat } from "@/components/ui";
import { formatDate, formatPln } from "@/lib/format";
import { ORDER_STATUS, TICKET_STATUS } from "@/lib/labels";
import { requirePermission } from "@/server/auth/dal";
import { can } from "@/server/auth/policy";
import { clientActivity, getClient } from "@/server/clients";
import { anonymizeClientAction, saveClientAction } from "../actions";
import { ClientFields } from "../client-fields";
import { sum } from "@/domain/decimal";
import { ordersOwnerFilter } from "@/server/order-access";

export default async function ClientPage({ params }: PageProps<"/klienci/[id]">) {
  const user = await requirePermission("clients.read");
  const { id } = await params;
  const { db } = await getDb();
  const c = await getClient(db, id);
  if (!c) notFound();
  const a = await clientActivity(db, id, ordersOwnerFilter(user));
  const money = can(user, "orders.finance");
  const revenue = sum(
    ...a.orders.map((o) => o.revenueNet ?? 0),
    ...a.sales.map((s) => s.sale.revenueNet),
    ...a.tickets.map((t) => t.revenueNet ?? 0),
    ...a.appraisals.map((x) => x.fee ?? 0),
  );
  const margin = sum(...a.orders.map((o) => o.grossProfit ?? 0), ...a.sales.map((s) => s.sale.profit ?? 0));

  return (
    <>
      <PageHeader
        title={c.name}
        description={c.anonymizedAt ? "Dane osobowe usunięte (RODO)." : [c.email, c.phone].filter(Boolean).join(" · ")}
        back={{ href: "/klienci", label: "Klienci" }}
        actions={
          <>
            {can(user, "export") && <ButtonLink href={`/api/eksport/klient/${c.id}`}>Eksport danych (RODO)</ButtonLink>}
            {can(user, "orders.write") && <ButtonLink href={`/zlecenia/nowe?klient=${c.id}`} variant="primary">Nowe zlecenie</ButtonLink>}
          </>
        }
      />
      {money && (
        <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Zlecenia pracowni" value={a.orders.length} />
          <Stat label="Kamienie kupione" value={a.sales.length} />
          <Stat label="Przychód netto (łącznie)" value={formatPln(revenue.toFixed(2))} />
          <Stat label="Zysk brutto (zlecenia + kamienie)" value={formatPln(margin.toFixed(2))} />
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-[2fr_3fr]">
        <Card title="Dane klienta">
          {can(user, "clients.write") && !c.anonymizedAt ? (
            <ActionForm action={saveClientAction.bind(null, c.id)}>
              <ClientFields c={c} />
            </ActionForm>
          ) : (
            <p className="text-sm text-stone-600">Brak możliwości edycji.</p>
          )}
          {can(user, "users.manage") && !c.anonymizedAt && (
            <div className="mt-6 border-t border-stone-200 pt-3">
              <ActionForm
                action={anonymizeClientAction.bind(null, c.id)}
                submitLabel="Anonimizuj (RODO)"
                confirm="Usunąć nieodwracalnie dane osobowe klienta? Zlecenia i kwoty zostaną zachowane."
              >
                <p className="text-xs text-stone-500">Usuwa imię, e-mail, telefon i notatki. Rekordy finansowe pozostają.</p>
              </ActionForm>
            </div>
          )}
        </Card>
        <div className="space-y-4">
          <Card title="Zlecenia pracowni">
            <DataTable
              rows={a.orders}
              rowHref={(o) => `/zlecenia/${o.id}`}
              empty="Brak zleceń."
              columns={[
                { key: "n", label: "Numer", render: (o) => o.number },
                { key: "d", label: "Data", render: (o) => formatDate(o.orderDate) },
                { key: "p", label: "Projekt", render: (o) => o.designDescription ?? "–" },
                { key: "s", label: "Status", render: (o) => <Badge color={ORDER_STATUS[o.status].color}>{ORDER_STATUS[o.status].label}</Badge> },
                ...(money ? [{ key: "r", label: "Przychód netto", align: "right" as const, render: (o: (typeof a.orders)[number]) => formatPln(o.revenueNet) }] : []),
              ]}
            />
          </Card>
          <Card title="Kamienie sprzedane klientowi">
            <DataTable
              rows={a.sales}
              rowHref={(s) => `/kamienie/${s.stone.id}`}
              empty="Brak."
              columns={[
                { key: "st", label: "Kamień", render: (s) => s.stone.description ?? s.stone.certificateNo ?? "kamień" },
                { key: "d", label: "Data", render: (s) => formatDate(s.sale.saleDate) },
                ...(money
                  ? [
                      { key: "r", label: "Przychód netto", align: "right" as const, render: (s: (typeof a.sales)[number]) => formatPln(s.sale.revenueNet) },
                      { key: "p", label: "Zysk", align: "right" as const, render: (s: (typeof a.sales)[number]) => formatPln(s.sale.profit) },
                    ]
                  : []),
              ]}
            />
          </Card>
          <Card title="Ekspertyzy, serwis i skup">
            <ul className="space-y-1 text-sm">
              {a.appraisals.map((x) => (
                <li key={x.id}>
                  <Link className="underline" href={`/ekspertyzy/${x.id}`}>Ekspertyza {x.number}</Link> · {formatDate(x.appraisalDate)} · {formatPln(x.finalValue)}
                </li>
              ))}
              {a.tickets.map((t) => (
                <li key={t.id}>
                  <Link className="underline" href={`/serwis/${t.id}`}>Serwis: {t.serviceType}</Link> · {formatDate(t.receivedAt)} ·{" "}
                  <Badge color={TICKET_STATUS[t.status].color}>{TICKET_STATUS[t.status].label}</Badge>
                </li>
              ))}
              {a.buybacks.map((b) => (
                <li key={b.id}>
                  Skup złota · {formatDate(b.buybackDate)} · {formatPln(b.totalPaid)}
                </li>
              ))}
              {a.appraisals.length + a.tickets.length + a.buybacks.length === 0 && <li className="text-stone-500">Brak.</li>}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
