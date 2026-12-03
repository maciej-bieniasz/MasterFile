import { desc } from "drizzle-orm";
import { getDb } from "@/db/client";
import { jobRuns, marketRates } from "@/db/schema";
import { ActionForm } from "@/components/action-form";
import { DateField, FieldGrid, NumberField, SelectField, TextField } from "@/components/fields";
import { Badge, Card, DataTable, PageHeader } from "@/components/ui";
import { metalPricePerGram } from "@/domain/pricing";
import { formatDate, formatNum, formatPln } from "@/lib/format";
import { requirePermission } from "@/server/auth/dal";
import { can } from "@/server/auth/policy";
import { latestRate, RATE_KINDS, type MarketRateKind } from "@/server/market/service";
import { manualRateAction, syncNbpFormAction } from "../actions";

export const metadata = { title: "Kursy i ceny metali" };

const KINDS = Object.keys(RATE_KINDS) as MarketRateKind[];

export default async function RatesPage() {
  const user = await requirePermission("rates.read");
  const { db } = await getDb();
  const [current, history, runs] = await Promise.all([
    Promise.all(KINDS.map((k) => latestRate(db, k))),
    db.select().from(marketRates).orderBy(desc(marketRates.rateDate), desc(marketRates.fetchedAt)).limit(120),
    db.select().from(jobRuns).orderBy(desc(jobRuns.startedAt)).limit(5),
  ]);
  const gold = current[2];
  const pt = current[3];

  return (
    <>
      <PageHeader title="Kursy walut i ceny metali" description="Jedno źródło parametrów dla wszystkich wycen. Wpis ręczny z danego dnia ma pierwszeństwo przed NBP." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Obowiązujące wartości">
          <DataTable
            rows={KINDS.map((k, i) => ({ k, r: current[i] }))}
            columns={[
              { key: "k", label: "Parametr", render: (x) => RATE_KINDS[x.k] },
              { key: "v", label: "Wartość", align: "right", render: (x) => formatNum(x.r?.value, 4) },
              { key: "d", label: "Z dnia", render: (x) => formatDate(x.r?.date) },
              { key: "s", label: "Źródło", render: (x) => (x.r ? <Badge color={x.r.source === "NBP" ? "blue" : "amber"}>{x.r.source === "NBP" ? "NBP" : "ręcznie"}</Badge> : <Badge color="red">brak</Badge>) },
            ]}
          />
          <ActionForm action={syncNbpFormAction} submitLabel="Pobierz teraz z NBP" className="mt-3 space-y-2">
            <p className="text-xs text-stone-500">
              Automatycznie co godzinę, gdy brakuje dzisiejszych notowań. NBP nie publikuje ceny platyny – wpisuj ją ręcznie.
            </p>
          </ActionForm>
          <ul className="mt-3 space-y-0.5 text-xs text-stone-500">
            {runs.map((r) => (
              <li key={r.id}>
                {r.startedAt.toLocaleString("pl-PL", { timeZone: "Europe/Warsaw" })} · {r.ok ? "OK" : r.ok === false ? "błąd" : "w toku"} · {r.message}
              </li>
            ))}
          </ul>
        </Card>
        <div className="space-y-4">
          <Card title="Cena metalu wg próby (PLN/g)">
            <DataTable
              rows={(
                [
                  ["Złoto 999", { metal: "gold", fineness: 999 }],
                  ["Złoto 750", { metal: "gold", fineness: 750 }],
                  ["Złoto 585", { metal: "gold", fineness: 585 }],
                  ["Złoto 375", { metal: "gold", fineness: 375 }],
                  ["Platyna 950", { metal: "platinum", fineness: 950 }],
                ] as const
              ).map(([label, alloy]) => {
                let v: string | null = null;
                try {
                  if (gold) v = metalPricePerGram(alloy, { gold999PerGram: gold.value, platinum999PerGram: pt?.value, usdPln: 0, eurPln: 0, vatRate: 0 }).toFixed(2);
                } catch {
                  v = null;
                }
                return { label, v };
              })}
              columns={[
                { key: "l", label: "Próba", render: (x) => x.label },
                { key: "v", label: "PLN/g", align: "right", render: (x) => (x.v ? formatPln(x.v) : "brak ceny"), sortValue: (x) => (x.v ? Number(x.v) : null) },
              ]}
            />
          </Card>
          {can(user.role, "rates.write") && (
            <Card title="Wpis ręczny">
              <ActionForm action={manualRateAction} submitLabel="Zapisz">
                <FieldGrid cols={2}>
                  <SelectField label="Parametr" name="kind" allowEmpty={false} options={KINDS.map((k) => ({ value: k, label: RATE_KINDS[k] }))} />
                  <DateField label="Na dzień" name="date" hint="puste = dziś" />
                  <NumberField label="Wartość" name="value" required />
                  <TextField label="Notatka" name="note" placeholder="np. cena zakupu w Tavex" />
                </FieldGrid>
              </ActionForm>
            </Card>
          )}
        </div>
      </div>
      <h2 className="mb-2 mt-6 font-medium">Historia notowań</h2>
      <DataTable
        rows={history}
        columns={[
          { key: "d", label: "Data", render: (r) => formatDate(r.rateDate) },
          { key: "k", label: "Parametr", render: (r) => RATE_KINDS[r.kind as MarketRateKind] ?? r.kind },
          { key: "v", label: "Wartość", align: "right", render: (r) => formatNum(r.value, 4) },
          { key: "s", label: "Źródło", render: (r) => r.source },
          { key: "n", label: "Notatka", render: (r) => r.note ?? "" },
        ]}
      />
    </>
  );
}
