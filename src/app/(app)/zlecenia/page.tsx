import Link from "next/link";
import { getDb } from "@/db/client";
import { Badge, ButtonLink, DataTable, FilterBar, FilterSelect, PageHeader, Pagination, SearchInput, Tabs, cx } from "@/components/ui";
import { formatDate, formatNum, formatPct, formatPln } from "@/lib/format";
import { ORDER_STATUS, options } from "@/lib/labels";
import { requirePermission } from "@/server/auth/dal";
import { can, seesAllOrders, seesClients } from "@/server/auth/policy";
import { contractorOptions, dictionaryOptions, pageOf, PAGE_SIZE, str } from "@/server/common";
import { readTableLayout } from "@/server/table-layout";
import { InlineSelect } from "./inline-select";
import type { BadgeColor } from "@/components/ui";
import { listOrders } from "@/server/orders";
import { todayIso } from "@/domain/workflow";
import { ordersOwnerFilter } from "@/server/order-access";
import { DeniedNotice } from "../denied-notice";

export const metadata = { title: "Zlecenia pracowni" };

const ALLOYS = [
  { value: "585", label: "585", color: "gray" as const },
  { value: "750", label: "750", color: "gray" as const },
  { value: "950", label: "950 (platyna)", color: "gray" as const },
];

/** Próbki kolorów złota (kody słownika „gold_color”). */
const GOLD_SWATCH: Record<string, string> = {
  yellow: "#d9b45a",
  white: "#ece9e2",
  rose: "#d9a08f",
  mix: "linear-gradient(135deg, #d9b45a 0 50%, #ece9e2 50% 100%)",
  platinum: "#b9bcc0",
};

/** Kolor priorytetu wg kodu słownika „priority”. */
const PRIORITY_COLOR: Record<string, BadgeColor> = { urgent: "red", high: "amber", medium: "blue", low: "gray", very_low: "gray" };

/** Dłuższy tekst przycięty do 2 linii (pełna treść w podpowiedzi). */
function Clamp({ children }: { children: string | null | undefined }) {
  if (!children) return "–";
  return (
    <span className="line-clamp-2 max-w-[16rem] [overflow-wrap:anywhere]" title={children}>
      {children}
    </span>
  );
}

const KANBAN_COLUMNS = ["todo", "in_production", "to_ship", "on_hold", "done"] as const;

export default async function OrdersPage({ searchParams }: PageProps<"/zlecenia">) {
  const user = await requirePermission("orders.read");
  const sp = await searchParams;
  const view = str(sp.widok) === "kanban" ? "kanban" : "tabela";
  const q = str(sp.q);
  const status = str(sp.status);
  const contractor = str(sp.podwykonawca);
  const overdue = str(sp.opoznione) === "1";
  const page = view === "kanban" ? 1 : pageOf(sp);
  const { db } = await getDb();
  const [{ rows, total }, contractors, priorities, purchaseTypes, goldColors, reviewStatuses, layout] = await Promise.all([
    listOrders(db, { q, status, contractor, overdue, open: view === "kanban" && !status, owner: ordersOwnerFilter(user), showClient: seesClients(user), page, pageSize: view === "kanban" ? 500 : undefined }),
    contractorOptions(db),
    dictionaryOptions(db, "priority"),
    dictionaryOptions(db, "purchase_type"),
    dictionaryOptions(db, "gold_color"),
    dictionaryOptions(db, "review_status"),
    readTableLayout("zlecenia-v2"),
  ]);
  const labelOf = (opts: { value: string; label: string }[], v: string | null) => (v ? (opts.find((o) => o.value === v)?.label ?? v) : "–");
  const priorityRank = new Map(priorities.map((p, i) => [p.value, i]));
  const priorityOptions = priorities.map((p) => ({ ...p, color: PRIORITY_COLOR[p.value] ?? ("gray" as const) }));
  const goldOptions = goldColors.map((g) => ({ ...g, swatch: GOLD_SWATCH[g.value] }));
  type Row = (typeof rows)[number];
  const spec = (r: Row) => (r.o.spec ?? {}) as Record<string, string | null | undefined>;
  const money = can(user, "orders.finance");
  const editable = can(user, "orders.write");
  const statusOptions = Object.entries(ORDER_STATUS).map(([value, s]) => ({ value, label: s.label, color: s.color }));
  const today = todayIso();
  const late = (d: string | null, s: string) => d && d < today && s !== "done" && s !== "cancelled";
  const params = { q, status, podwykonawca: contractor, opoznione: overdue ? "1" : undefined };
  const qs = (extra: Record<string, string>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...params, ...extra })) if (v) u.set(k, v);
    return `?${u}`;
  };

  return (
    <>
      <DeniedNotice show={sp["brak-dostepu"]} />
      <PageHeader
        title="Zlecenia pracowni"
        actions={
          <>
            {can(user, "export") && <ButtonLink href={`/api/eksport/zlecenia${qs({ format: "xlsx" })}`}>Eksport XLSX</ButtonLink>}
            {can(user, "orders.write") && (
              <ButtonLink href="/zlecenia/nowe" variant="primary">
                Nowe zlecenie
              </ButtonLink>
            )}
          </>
        }
      />
      <Tabs
        active={view}
        tabs={[
          { key: "tabela", label: "Tabela", href: `/zlecenia${qs({})}` },
          { key: "kanban", label: "Tablica (kanban)", href: `/zlecenia${qs({ widok: "kanban" })}` },
        ]}
      />
      <FilterBar>
        {view === "kanban" && <input type="hidden" name="widok" value="kanban" />}
        <SearchInput defaultValue={q} placeholder={seesClients(user) ? "Numer, nr ref., klient, projekt, certyfikat" : "Numer, nr ref., projekt, certyfikat"} />
        <FilterSelect name="status" label="Status" defaultValue={status} options={options(ORDER_STATUS)} />
        <FilterSelect name="podwykonawca" label="Podwykonawca" defaultValue={contractor} options={contractors} />
        <label className="flex items-center gap-1.5 pb-2 text-sm">
          <input type="checkbox" name="opoznione" value="1" defaultChecked={overdue} /> po terminie
        </label>
      </FilterBar>

      {view === "tabela" ? (
        <>
          <DataTable
            rows={rows}
            rowHref={(r) => `/zlecenia/${r.o.id}`}
            // Nowy identyfikator: wcześniejsze zapisane układy nie przesłaniają nowego widoku podstawowego.
            layoutId="zlecenia-v2"
            initialLayout={layout}
            columns={[
              // Widok podstawowy (kolejność jak ustalona dla pracowni; litery = kolumny arkusza pipeline).
              // Dane klienta tylko z uprawnieniem „Klienci i leady”.
              ...(seesClients(user) ? [{ key: "c", label: "Klient", render: (r: (typeof rows)[number]) => r.clientName ?? "bez klienta" }] : []), // A
              { key: "ref", label: "Nr ref.", title: "Numer referencyjny", render: (r) => r.o.referenceNo ?? "–" }, // G
              { key: "p", label: "Projekt", render: (r) => <Clamp>{r.o.designDescription}</Clamp> }, // D
              {
                key: "s",
                label: "Status",
                render: (r) => {
                  const badge = <Badge color={ORDER_STATUS[r.o.status].color}>{ORDER_STATUS[r.o.status].label}</Badge>;
                  return editable ? (
                    <InlineSelect orderId={r.o.id} field="status" label="Status" value={r.o.status} options={statusOptions} allowEmpty={false} />
                  ) : (
                    badge
                  );
                },
                sortValue: (r) => ORDER_STATUS[r.o.status].label,
              }, // X
              {
                key: "pr",
                label: "Priorytet",
                render: (r) => {
                  const shown = r.o.priority ? <Badge color={PRIORITY_COLOR[r.o.priority] ?? "gray"}>{labelOf(priorities, r.o.priority)}</Badge> : "–";
                  return editable ? <InlineSelect orderId={r.o.id} field="priority" label="Priorytet" value={r.o.priority} options={priorityOptions} /> : shown;
                },
                // Rosnąco = od najpilniejszych.
                sortValue: (r) => (r.o.priority ? (priorityRank.get(r.o.priority) ?? 99) : null),
              }, // J
              {
                key: "kz",
                label: "Kolor złota",
                render: (r) =>
                  editable ? (
                    <InlineSelect orderId={r.o.id} field="goldColor" label="Kolor złota" value={r.o.goldColor} options={goldOptions} />
                  ) : (
                    labelOf(goldColors, r.o.goldColor)
                  ),
                sortValue: (r) => (r.o.goldColor ? labelOf(goldColors, r.o.goldColor) : null),
              }, // K
              {
                key: "al",
                label: "Próba",
                render: (r) =>
                  editable ? (
                    <InlineSelect orderId={r.o.id} field="alloy" label="Próba" value={r.o.alloy ? String(r.o.alloy) : null} options={ALLOYS} />
                  ) : (
                    (r.o.alloy ?? "–")
                  ),
                sortValue: (r) => r.o.alloy,
              }, // L
              { key: "op", label: "Oprawa", render: (r) => <Clamp>{spec(r).setting}</Clamp> }, // Q
              { key: "la", label: "Łapka", render: (r) => <Clamp>{spec(r).prongs}</Clamp> }, // R
              { key: "rz", label: "Rozmiar", render: (r) => spec(r).size ?? "–" }, // S
              {
                key: "img",
                label: "Zdjęcie",
                render: (r) => {
                  const v = spec(r).referenceImage;
                  if (!v) return "–";
                  return /^https?:\/\//i.test(v) ? (
                    <a href={v} target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-taupe-dark">
                      zobacz
                    </a>
                  ) : (
                    <Clamp>{v}</Clamp>
                  );
                },
              }, // T
              { key: "gr", label: "Grawer", render: (r) => <Clamp>{spec(r).engraving}</Clamp> },
              { key: "kom", label: "Komentarze", render: (r) => <Clamp>{spec(r).comments}</Clamp> }, // U
              {
                key: "km",
                label: "Kamień centralny",
                render: (r) => <Clamp>{[r.o.mainStoneDescription, r.o.mainStoneCarat && Number(r.o.mainStoneCarat) ? `${formatNum(r.o.mainStoneCarat)} ct` : null].filter(Boolean).join(" · ")}</Clamp>,
              }, // M + N
              {
                key: "kb",
                label: "Kamienie boczne",
                render: (r) => <Clamp>{[r.o.sideStonesDescription, r.o.sideStonesCarat && Number(r.o.sideStonesCarat) ? `${formatNum(r.o.sideStonesCarat)} ct` : null].filter(Boolean).join(" · ")}</Clamp>,
              }, // O + P
              { key: "cert", label: "Nr raportu", title: "Numer raportu (certyfikat)", render: (r) => r.o.certificate ?? "–" }, // V
              {
                key: "t",
                label: "Deadline",
                render: (r) => <span className={cx("whitespace-nowrap", late(r.o.deadline, r.o.status) && "font-medium text-red-700")}>{formatDate(r.o.deadline)}</span>,
              }, // W = data zamówienia + 35 dni
              {
                key: "n",
                label: "Nr zamówienia",
                title: "Numer zamówienia",
                render: (r) => <span className="whitespace-nowrap">{r.o.orderNo ?? "–"}</span>,
                // „NN/MM/RRRR”: sortowanie chronologiczne po roku, miesiącu i numerze.
                sortValue: (r) => {
                  const m = r.o.orderNo?.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
                  return m ? Number(m[3]) * 10000 + Number(m[2]) * 100 + Number(m[1]) : (r.o.orderNo ?? null);
                },
              }, // H
              { key: "d", label: "Data zamówienia", render: (r) => formatDate(r.o.orderDate) }, // I
              { key: "pj", label: "Projektant", render: (r) => r.designer ?? "–" }, // E
              { key: "opiekun", label: "Opiekun", render: (r) => r.ownerName ?? "–", defaultHidden: !seesAllOrders(user) },
              { key: "st", label: "Setter", render: (r) => r.setter ?? "–" }, // F

              // Dodatkowe – do włączenia w panelu „Kolumny”.
              { key: "sys", label: "Nr systemowy", defaultHidden: true, render: (r) => <span className="whitespace-nowrap">{r.o.number}</span> },
              {
                key: "e",
                label: "Etap / wykonawca",
                defaultHidden: true,
                render: (r) => (r.stage ? `${r.stage.label}${r.stage.contractor ? ` · ${r.stage.contractor}` : ""}` : "–"),
              },
              // Profil klienta (typ zakupu, potencjał, opinia) – tylko z „Klienci i leady”; kolumny ukryte domyślnie i tak trafiają do przeglądarki.
              ...(seesClients(user)
                ? [
                    { key: "typ", label: "Typ zakupu", defaultHidden: true, render: (r: (typeof rows)[number]) => labelOf(purchaseTypes, r.o.purchaseType) },
                    { key: "hp", label: "Wysoki potencjał", defaultHidden: true, render: (r: (typeof rows)[number]) => (r.o.highPotential ? "tak" : r.o.highPotential === false ? "nie" : "–") },
                  ]
                : []),
              { key: "kmc", label: "Kamień centralny ct", align: "right", defaultHidden: true, render: (r) => (r.o.mainStoneCarat ? formatNum(r.o.mainStoneCarat) : "–") },
              { key: "kbc", label: "Kamienie boczne ct", align: "right", defaultHidden: true, render: (r) => (r.o.sideStonesCarat ? formatNum(r.o.sideStonesCarat) : "–") },
              { key: "mo", label: "Masa odlewu (g)", align: "right", defaultHidden: true, render: (r) => (r.o.castingGrams ? formatNum(r.o.castingGrams) : "–") },
              { key: "mg", label: "Masa gotowa (g)", align: "right", defaultHidden: true, render: (r) => (r.o.finishedGrams ? formatNum(r.o.finishedGrams) : "–") },
              { key: "zr", label: "Zrealizowano", defaultHidden: true, render: (r) => formatDate(r.o.completedAt) },
              ...(seesClients(user) ? [{ key: "opn", label: "Opinia", defaultHidden: true, render: (r: (typeof rows)[number]) => labelOf(reviewStatuses, r.o.reviewStatus) }] : []),
              ...(money
                ? [
                    { key: "r", label: "Przychód netto", align: "right" as const, defaultHidden: true, render: (r: Row) => formatPln(r.o.revenueNet) },
                    { key: "kmet", label: "Koszt metalu", align: "right" as const, defaultHidden: true, render: (r: Row) => formatPln(r.o.metalCost) },
                    { key: "kc", label: "Koszt netto", align: "right" as const, defaultHidden: true, render: (r: Row) => formatPln(r.o.totalCostNet) },
                    { key: "g", label: "GP", align: "right" as const, defaultHidden: true, render: (r: Row) => formatPln(r.o.grossProfit) },
                    { key: "m", label: "GM%", align: "right" as const, defaultHidden: true, render: (r: Row) => formatPct(r.o.grossMargin) },
                  ]
                : []),
            ]}
          />
          <Pagination page={page} pageSize={PAGE_SIZE} total={total} params={params} />
        </>
      ) : (
        <div className="grid gap-3 overflow-x-auto md:grid-cols-5">
          {KANBAN_COLUMNS.map((col) => {
            const items = rows.filter((r) => r.o.status === col);
            return (
              <div key={col} className="min-w-56 rounded-lg bg-mist p-2">
                <div className="mb-2 flex items-center justify-between px-1 text-sm font-medium">
                  {ORDER_STATUS[col].label}
                  <span className="text-xs text-stone-500">{items.length}</span>
                </div>
                <div className="space-y-2">
                  {items.map((r) => (
                    <Link key={r.o.id} href={`/zlecenia/${r.o.id}`} className="block rounded border border-line bg-white p-2 text-sm hover:shadow-sm">
                      <div className="flex justify-between gap-2">
                        <span className="font-medium">{r.o.number}</span>
                        <span className={cx("text-xs", late(r.o.deadline, r.o.status) ? "font-medium text-red-700" : "text-stone-500")}>
                          {formatDate(r.o.deadline)}
                        </span>
                      </div>
                      {seesClients(user) && <div className="text-stone-700">{r.clientName ?? "bez klienta"}</div>}
                      {r.o.designDescription && <div className="line-clamp-2 text-xs text-stone-500">{r.o.designDescription}</div>}
                      {r.stage && (
                        <div className="mt-1 text-xs">
                          <Badge color="blue">{r.stage.label}</Badge> {r.stage.contractor && <span className="text-stone-500">{r.stage.contractor}</span>}
                        </div>
                      )}
                    </Link>
                  ))}
                  {col === "done" && !status && <p className="px-1 text-xs text-stone-500">Zrealizowane ukryte – wybierz status „Zrealizowane”.</p>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
