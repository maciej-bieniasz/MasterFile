import Link from "next/link";
import { redirect } from "next/navigation";
import { and, count, eq, inArray, isNull, lt, notInArray, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { leads, orderStages, serviceTickets, stonePurchases, stones, workshopOrders } from "@/db/schema";
import { Badge, Card, DataTable, PageHeader, Stat } from "@/components/ui";
import { todayIso } from "@/domain/workflow";
import { formatDate, formatNum, formatPln } from "@/lib/format";
import { ORDER_STATUS } from "@/lib/labels";
import { requireUser } from "@/server/auth/dal";
import { can, seesClients, seesDashboard } from "@/server/auth/policy";
import { homePath } from "@/server/nav";
import { DeniedNotice } from "./denied-notice";
import { pnl } from "@/server/finance";
import { latestRate, RATE_KINDS, type MarketRateKind } from "@/server/market/service";
import { listOrders } from "@/server/orders";
import { assignedTo, ordersOwnerFilter } from "@/server/order-access";

export default async function Dashboard({ searchParams }: PageProps<"/">) {
  const user = await requireUser();
  const denied = (await searchParams)["brak-dostepu"];
  // Pracownik „tylko zlecenia” nie ma pulpitu: start (i komunikat o braku dostępu) w jego pierwszej zakładce.
  if (!seesDashboard(user)) {
    const home = homePath(user);
    if (home) redirect(denied ? `${home}?brak-dostepu=${encodeURIComponent(String(denied))}` : home);
    return (
      <>
        <DeniedNotice show={denied} />
        <PageHeader title="Brak dostępnych sekcji" description="Twoje konto nie ma jeszcze żadnych uprawnień. Poproś administratora o ich nadanie." />
      </>
    );
  }
  const { db } = await getDb();
  // Kafelki innych modułów tylko z dostępem do nich.
  const sees = { orders: can(user, "orders.read"), stones: can(user, "stones.read"), service: can(user, "service.read"), leads: can(user, "clients.read"), rates: can(user, "rates.read") };
  const today = todayIso();
  const open = notInArray(workshopOrders.status, ["done", "cancelled"]);
  // Pracownik z „własnymi zleceniami” widzi liczniki i spóźnienia tylko swoich zleceń.
  const owner = ordersOwnerFilter(user);
  // Bez dostępu do zleceń (np. sam moduł kamieni) – żadnych danych zleceń, także tych, w których jest projektantem lub setterem.
  const mine = !sees.orders ? sql`false` : owner ? assignedTo(owner) : undefined;
  const kinds = Object.keys(RATE_KINDS) as MarketRateKind[];

  const [[{ openOrders }], [{ overdue }], [{ toShip }], [{ inTransit }], [{ unpaid }], [{ tickets }], [{ newLeads }], blocked, rates, late] = await Promise.all([
    db.select({ openOrders: count() }).from(workshopOrders).where(and(isNull(workshopOrders.deletedAt), open, mine)),
    db.select({ overdue: count() }).from(workshopOrders).where(and(isNull(workshopOrders.deletedAt), open, lt(workshopOrders.deadline, today), mine)),
    db.select({ toShip: count() }).from(workshopOrders).where(and(isNull(workshopOrders.deletedAt), eq(workshopOrders.status, "to_ship"), mine)),
    db.select({ inTransit: count() }).from(stones).where(and(isNull(stones.deletedAt), eq(stones.location, "in_transit"))),
    db.select({ unpaid: sql<string>`coalesce(sum(${stonePurchases.costPln}),0)` }).from(stonePurchases).where(and(isNull(stonePurchases.deletedAt), inArray(stonePurchases.paymentStatus, ["to_pay", "settling"]))),
    db.select({ tickets: count() }).from(serviceTickets).where(and(isNull(serviceTickets.deletedAt), inArray(serviceTickets.status, ["todo", "in_progress"]))),
    db.select({ newLeads: count() }).from(leads).where(and(isNull(leads.deletedAt), eq(leads.status, "new"))),
    db
      .select({ n: count() })
      .from(orderStages)
      .innerJoin(workshopOrders, eq(workshopOrders.id, orderStages.orderId))
      .where(and(eq(orderStages.status, "blocked"), isNull(workshopOrders.deletedAt), mine)),
    Promise.all(kinds.map((k) => latestRate(db, k))),
    sees.orders ? listOrders(db, { overdue: true, owner, showClient: seesClients(user), page: 1, pageSize: 500 }) : { rows: [], total: 0 },
  ]);
  const finance = can(user, "finance.read");
  const month = Number(today.slice(5, 7));
  const pl = finance ? (await pnl(db, Number(today.slice(0, 4))))[month - 1] : null;

  return (
    <>
      <DeniedNotice show={denied} />
      <PageHeader title={`Dzień dobry${user.name ? `, ${user.name.split(" ")[0]}` : ""}`} description={formatDate(today)} />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        {sees.orders && (
          <>
          <Link href="/zlecenia?widok=kanban"><Stat label="Zlecenia w toku" value={openOrders} /></Link>
          <Link href="/zlecenia?opoznione=1"><Stat label="Po terminie" value={<span className={overdue ? "text-red-700" : ""}>{overdue}</span>} /></Link>
          <Link href="/zlecenia?status=to_ship"><Stat label="Do wysłania" value={toShip} /></Link>
          <Stat label="Etapy z problemem" value={<span className={blocked[0].n ? "text-red-700" : ""}>{blocked[0].n}</span>} />
          </>
        )}
        {sees.stones && <Link href="/kamienie?lokalizacja=in_transit"><Stat label="Kamienie w drodze" value={inTransit} /></Link>}
        {sees.service && <Link href="/serwis"><Stat label="Serwis otwarty" value={tickets} /></Link>}
        {sees.leads && <Link href="/leady?status=new"><Stat label="Nowe leady" value={newLeads} /></Link>}
      </div>
      {pl && (
        <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Przychód netto w tym miesiącu" value={formatPln(pl.revenueTotal)} />
          <Stat label="Zysk brutto w tym miesiącu" value={formatPln(pl.grossProfit)} />
          <Stat label="Wynik netto w tym miesiącu" value={formatPln(pl.net)} />
          <Stat label="Zakupy kamieni do zapłaty" value={formatPln(unpaid)} />
        </div>
      )}
      <div className="grid items-start gap-4 xl:grid-cols-[3fr_2fr]">
        {sees.orders && (
        <Card title={`Zlecenia po terminie (${late.rows.length})`}>
          <DataTable
            maxHeight="26rem"
            rows={late.rows}
            rowHref={(r) => `/zlecenia/${r.o.id}`}
            empty="Brak zleceń po terminie."
            columns={[
              { key: "n", label: "Zlecenie", render: (r) => r.o.number },
              ...(seesClients(user) ? [{ key: "c", label: "Klient", render: (r: (typeof late.rows)[number]) => r.clientName ?? "–" }] : []),
              { key: "t", label: "Termin", render: (r) => <span className="text-red-700">{formatDate(r.o.deadline)}</span> },
              { key: "s", label: "Status", render: (r) => <Badge color={ORDER_STATUS[r.o.status].color}>{ORDER_STATUS[r.o.status].label}</Badge> },
              { key: "e", label: "Etap", render: (r) => (r.stage ? `${r.stage.label}${r.stage.contractor ? ` · ${r.stage.contractor}` : ""}` : "–") },
            ]}
          />
        </Card>
        )}
        {sees.rates && (
        <Card title="Kursy i ceny metali" actions={<Link href="/ustawienia/parametry" className="text-xs underline">szczegóły</Link>}>
          <DataTable
            maxHeight="26rem"
            rows={kinds.map((k, i) => ({ k, r: rates[i] }))}
            columns={[
              { key: "p", label: "Parametr", render: (x) => RATE_KINDS[x.k] },
              { key: "v", label: "Wartość", align: "right", render: (x) => (x.r ? formatNum(x.r.value, 4) : <Badge color="red">brak</Badge>), sortValue: (x) => (x.r ? Number(x.r.value) : null) },
              { key: "d", label: "Notowanie", align: "right", render: (x) => (x.r ? `${formatDate(x.r.date)} ${x.r.source === "NBP" ? "NBP" : "ręcznie"}` : ""), sortValue: (x) => x.r?.date ?? null },
            ]}
          />
        </Card>
        )}
      </div>
    </>
  );
}
