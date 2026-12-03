import { and, asc, isNull, notInArray } from "drizzle-orm";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getDb } from "@/db/client";
import { stones } from "@/db/schema";
import { ActionForm } from "@/components/action-form";
import { DateField, FieldGrid, NumberField, SelectField, TextField } from "@/components/fields";
import { Badge, Button, ButtonLink, Card, DataTable, DefinitionList, PageHeader, Stat } from "@/components/ui";
import { formatDate, formatNum, formatPct, formatPln } from "@/lib/format";
import { COST_LINE_LABELS, ORDER_STATUS, STAGE_STATUS, STONE_LOCATION, options, recordOptions } from "@/lib/labels";
import { rateGrossProfit } from "@/domain/pricing";
import { requirePermission } from "@/server/auth/dal";
import { can, seesAllOrders, seesClients } from "@/server/auth/policy";
import { contractorOptions, stageList } from "@/server/common";
import { orderFormOptions } from "@/server/order-options";
import { getOrder, weightsOf } from "@/server/orders";
import { loadSettings } from "@/server/market/service";
import { AttachmentsCard } from "@/components/attachments";
import { AuditTrail } from "@/components/audit-trail";
import {
  addCostLineAction,
  addStageAction,
  attachStoneAction,
  deleteOrderAction,
  detachStoneAction,
  refreshSnapshotAction,
  removeCostLineAction,
  removeStageAction,
  saveOrderAction,
  saveWeightsAction,
  setOrderStatusAction,
  updateStageAction,
} from "../actions";
import { OrderFields } from "../order-fields";
import { hasOrderAccess } from "@/server/order-access";

const RATING = {
  reject: { label: "Poniżej progu – do odrzucenia", color: "red" },
  standard: { label: "Standard", color: "gray" },
  attractive: { label: "Atrakcyjne", color: "green" },
  high_value: { label: "Wysoka wartość", color: "violet" },
} as const;

export default async function OrderPage({ params }: PageProps<"/zlecenia/[id]">) {
  const user = await requirePermission("orders.read");
  const { id } = await params;
  const { db } = await getDb();
  // Pracownik z „własnymi zleceniami”: cudze zlecenie wygląda jak nieistniejące.
  if (!(await hasOrderAccess(db, user, id))) notFound();
  const data = await getOrder(db, id, { client: seesClients(user) });
  if (!data) notFound();
  const { o, client } = data;
  const money = can(user, "orders.finance");
  const write = can(user, "orders.write");
  const [opts, contractors, allStages, settings, freeStones] = await Promise.all([
    orderFormOptions(db, { owners: seesAllOrders(user), currentOwnerId: data.o.ownerId, clients: seesClients(user) }),
    contractorOptions(db),
    stageList(db),
    loadSettings(db),
    db
      .select()
      .from(stones)
      .where(and(isNull(stones.orderId), isNull(stones.deletedAt), notInArray(stones.location, ["sold", "returned"])))
      .orderBy(asc(stones.description)),
  ]);
  const w = weightsOf(o);
  const missingStages = allStages.filter((s) => !data.stages.some((x) => x.st.stage === s.code));
  const rating = o.grossProfit !== null ? rateGrossProfit(o.grossProfit, settings.grossProfitThresholds) : null;
  const snapWarning = o.alloy === 950 && data.snapshot && !data.snapshot.snapshot.platinum999PerGram;

  return (
    <>
      <PageHeader
        title={`Zlecenie ${o.number}`}
        description={
          <>
            {seesClients(user) && <>{client ? <Link className="underline" href={`/klienci/${client.id}`}>{client.name}</Link> : "bez klienta"} · </>}zamówione {formatDate(o.orderDate)} · termin{" "}
            {formatDate(o.deadline)}
          </>
        }
        back={{ href: "/zlecenia", label: "Zlecenia" }}
        actions={
          <>
            <Badge color={ORDER_STATUS[o.status].color}>{ORDER_STATUS[o.status].label}</Badge>
            <ButtonLink href={`/api/pdf/zlecenie/${o.id}`}>Karta zlecenia PDF</ButtonLink>
          </>
        }
      />

      {write && (
        <form className="mb-4 flex flex-wrap gap-2" action={setOrderStatusAction.bind(null, o.id)}>
          {o.status !== "on_hold" && o.status !== "cancelled" && (
            <Button name="status" value="on_hold" variant="secondary">Wstrzymaj</Button>
          )}
          {(o.status === "on_hold" || o.status === "cancelled") && (
            <Button name="status" value="todo" variant="secondary">Wznów (status z etapów)</Button>
          )}
          {o.status !== "done" && <Button name="status" value="done" variant="secondary">Oznacz jako zrealizowane</Button>}
          {o.status !== "cancelled" && <Button name="status" value="cancelled" variant="danger">Anuluj</Button>}
        </form>
      )}

      {money && (
        <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
          <Stat label="Przychód netto" value={formatPln(o.revenueNet)} />
          <Stat label="Koszt całkowity netto" value={formatPln(o.totalCostNet)} hint={`w tym metal ${formatPln(o.metalCost)}`} />
          <Stat label="Zysk brutto (GP)" value={formatPln(o.grossProfit)} />
          <Stat label="Marża (GM%)" value={formatPct(o.grossMargin)} />
          <Stat label="Ocena" value={rating ? <Badge color={RATING[rating].color}>{RATING[rating].label}</Badge> : "–"} />
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-[3fr_2fr]">
        <div className="space-y-4">
          <Card title="Etapy produkcji">
            <div className="space-y-2">
              {data.stages.map((s) => (
                <div key={s.st.id} className="rounded border border-stone-200 p-2">
                  <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                    <span className="font-medium">
                      {s.label} <Badge color={STAGE_STATUS[s.st.status].color}>{STAGE_STATUS[s.st.status].label}</Badge>
                    </span>
                    <span className="text-xs text-stone-500">
                      {s.st.doneAt ? `zakończony ${formatDate(s.st.doneAt.toISOString())}` : s.st.startedAt ? `rozpoczęty ${formatDate(s.st.startedAt.toISOString())}` : ""}
                    </span>
                  </div>
                  {write ? (
                    <ActionForm action={updateStageAction.bind(null, o.id, s.st.id)} submitLabel="Zapisz etap" className="space-y-2">
                      <FieldGrid cols={4}>
                        <SelectField label="Wykonawca" name="contractorId" options={contractors} defaultValue={s.st.contractorId} emptyLabel="pracownia / nieprzypisany" />
                        <SelectField label="Status" name="status" options={options(STAGE_STATUS)} defaultValue={s.st.status} allowEmpty={false} />
                        <DateField label="Termin etapu" name="dueDate" defaultValue={s.st.dueDate} />
                        <TextField label="Notatka" name="note" defaultValue={s.st.note} />
                      </FieldGrid>
                    </ActionForm>
                  ) : (
                    <p className="text-sm text-stone-600">{s.contractor ?? "nieprzypisany"} · termin {formatDate(s.st.dueDate)}</p>
                  )}
                  {write && (
                    <form action={removeStageAction.bind(null, o.id, s.st.id)} className="mt-1 text-right">
                      <button className="text-xs text-red-700 underline">usuń etap</button>
                    </form>
                  )}
                </div>
              ))}
              {data.stages.length === 0 && <p className="text-sm text-stone-500">Brak etapów.</p>}
            </div>
            {write && missingStages.length > 0 && (
              <form action={addStageAction.bind(null, o.id)} className="mt-3 flex items-end gap-2">
                <SelectField label="Dodaj etap" name="stage" options={missingStages.map((s) => ({ value: s.code, label: s.label }))} allowEmpty={false} />
                <Button variant="secondary">Dodaj</Button>
              </form>
            )}
          </Card>

          <Card title="Dane zlecenia">
            {write ? (
              <ActionForm action={saveOrderAction.bind(null, o.id)}>
                <OrderFields o={o} opts={opts} finance={money} />
              </ActionForm>
            ) : (
              <DefinitionList
                items={[
                  ["Projekt", o.designDescription],
                  ["Kamień główny", o.mainStoneDescription],
                  ["Kamienie boczne", o.sideStonesDescription],
                  ["Stop", o.alloy],
                ]}
              />
            )}
          </Card>
        </div>

        <div className="space-y-4">
          <Card title="Masy i ubytek">
            <DefinitionList
              items={[
                ["Masa kamieni", `${formatNum(w.stonesGrams.toString(), 3)} g`],
                ["Metal w wyrobie", w.metalNetGrams ? `${formatNum(w.metalNetGrams.toString(), 2)} g` : "–"],
                ["Ubytek materiału", w.materialLoss ? formatPct(w.materialLoss.toString()) : "–"],
              ]}
            />
            {write && (
              <ActionForm action={saveWeightsAction.bind(null, o.id)} submitLabel="Zapisz masy" className="mt-3 space-y-2">
                <FieldGrid cols={2}>
                  <NumberField label="Masa odlewu" name="castingGrams" defaultValue={o.castingGrams} suffix="g" />
                  <NumberField label="Masa gotowego wyrobu" name="finishedGrams" defaultValue={o.finishedGrams} suffix="g" />
                </FieldGrid>
                <TextField label="Uwagi do mas" name="weightNote" defaultValue={o.weightNote} />
              </ActionForm>
            )}
          </Card>

          <Card title="Kamienie z magazynu">
            <ul className="space-y-1 text-sm">
              {data.stones.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-2">
                  <span>
                    <Link className="underline" href={`/kamienie/${s.id}`}>{s.description ?? s.certificateNo ?? "kamień"}</Link>{" "}
                    <Badge color={STONE_LOCATION[s.location].color}>{STONE_LOCATION[s.location].label}</Badge>
                    {money && <span className="ml-1 text-stone-500">{s.clientOwned ? "kamień klienta" : formatPln(s.costPln)}</span>}
                  </span>
                  {write && (
                    <form action={detachStoneAction.bind(null, o.id, s.id)}>
                      <button className="text-xs text-red-700 underline">odepnij</button>
                    </form>
                  )}
                </li>
              ))}
              {data.stones.length === 0 && <li className="text-stone-500">Brak przypisanych kamieni.</li>}
            </ul>
            {write && freeStones.length > 0 && (
              <ActionForm action={attachStoneAction.bind(null, o.id)} submitLabel="Przypisz kamień" className="mt-3 space-y-2">
                <SelectField
                  label="Kamień z magazynu"
                  name="stoneId"
                  options={freeStones.map((s) => ({
                    value: s.id,
                    label: [s.description ?? s.shape, s.carat && `${s.carat} ct`, s.certificateNo].filter(Boolean).join(" · "),
                  }))}
                />
              </ActionForm>
            )}
          </Card>

          {money && (
            <Card title="Koszty">
              <DataTable
                rows={[
                  { id: "metal", type: "metal", description: o.clientSuppliedMetal ? "metal klienta" : `${o.alloy ?? "?"} · odlew ${formatNum(o.castingGrams)} g`, amountNet: o.metalCost, auto: true },
                  ...data.costLines,
                ]}
                columns={[
                  { key: "t", label: "Pozycja", render: (l) => COST_LINE_LABELS[l.type] ?? l.type },
                  { key: "d", label: "Opis", render: (l) => <span className="text-xs">{l.description ?? "–"}{l.auto && " (auto)"}</span> },
                  { key: "a", label: "Netto PLN", align: "right", render: (l) => formatPln(l.amountNet) },
                  {
                    key: "x",
                    label: "",
                    render: (l) =>
                      !l.auto ? (
                        <form action={removeCostLineAction.bind(null, o.id, l.id)}>
                          <button className="text-xs text-red-700 underline">usuń</button>
                        </form>
                      ) : null,
                  },
                ]}
                footer={
                  <tr>
                    <td className="px-3 py-1.5" colSpan={2}>Razem</td>
                    <td className="px-3 py-1.5 text-right">{formatPln(o.totalCostNet)}</td>
                    <td />
                  </tr>
                }
              />
              <ActionForm action={addCostLineAction.bind(null, o.id)} submitLabel="Dodaj koszt" className="mt-3 space-y-2">
                <FieldGrid cols={2}>
                  <SelectField
                    label="Rodzaj"
                    name="type"
                    allowEmpty={false}
                    options={recordOptions(COST_LINE_LABELS).filter((x) => x.value !== "metal" && x.value !== "main_stone")}
                  />
                  <SelectField label="Wykonawca" name="contractorId" options={contractors} />
                  <NumberField label="Kwota netto" name="amount" required />
                  <SelectField label="Waluta" name="currency" allowEmpty={false} options={["PLN", "USD", "EUR"].map((c) => ({ value: c, label: c }))} />
                </FieldGrid>
                <TextField label="Opis" name="description" />
              </ActionForm>
            </Card>
          )}

          {money && (
            <Card title="Parametry wyceny">
              {data.snapshot ? (
                <DefinitionList
                  items={[
                    ["Z dnia", formatDate(data.snapshot.createdAt.toISOString())],
                    ["Złoto (próba 1000)", `${formatNum(data.snapshot.snapshot.gold999PerGram)} zł/g`],
                    ["Platyna", data.snapshot.snapshot.platinum999PerGram ? `${formatNum(data.snapshot.snapshot.platinum999PerGram)} zł/g` : "brak"],
                    ["USD / EUR", `${formatNum(data.snapshot.snapshot.usdPln, 4)} / ${formatNum(data.snapshot.snapshot.eurPln, 4)}`],
                  ]}
                />
              ) : (
                <p className="text-sm text-amber-800">Brak zapisanych parametrów – koszt metalu nie jest liczony.</p>
              )}
              {snapWarning && <p className="mt-2 text-sm text-amber-800">Brak ceny platyny – wpisz ją ręcznie w „Kursy i ceny metali”.</p>}
              <ActionForm action={refreshSnapshotAction.bind(null, o.id)} submitLabel="Przelicz wg bieżących kursów" className="mt-3">
                <p className="text-xs text-stone-500">Zmienia koszt metalu zlecenia. Poprzednie parametry pozostają w historii zmian.</p>
              </ActionForm>
            </Card>
          )}

          <AttachmentsCard entityType="order" entityId={o.id} files={data.files} canWrite={write} showVisibility />
          {can(user, "audit.read") && <AuditTrail entityType="order" entityId={o.id} />}

          {money && (
            <Card title="Usuwanie">
              <ActionForm action={deleteOrderAction.bind(null, o.id)} submitLabel="Usuń zlecenie" confirm="Usunąć zlecenie? Kamienie zostaną odpięte.">
                <p className="text-xs text-stone-500">Zlecenie trafia do kosza (usunięcie miękkie, widoczne w historii zmian).</p>
              </ActionForm>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
