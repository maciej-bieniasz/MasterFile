import Link from "next/link";
import { getDb } from "@/db/client";
import { ActionForm } from "@/components/action-form";
import { FieldGrid, NumberField, SelectField, TextField } from "@/components/fields";
import { MonthChart } from "@/components/month-chart";
import { ButtonLink, Card, PageHeader, Stat, cx } from "@/components/ui";
import { ratio, sum } from "@/domain/decimal";
import { formatPct, formatPln } from "@/lib/format";
import { requirePermission } from "@/server/auth/dal";
import { can } from "@/server/auth/policy";
import { dictionaryLabels, str } from "@/server/common";
import { pnl, REVENUE_STREAMS, type PnlMonth, type Stream } from "@/server/finance";
import { addManualPnlAction } from "../actions";

export const metadata = { title: "P&L" };

const MONTHS = ["sty", "lut", "mar", "kwi", "maj", "cze", "lip", "sie", "wrz", "paź", "lis", "gru"];

type M = PnlMonth;

function Row({ months, label, get, strong, indent }: { months: M[]; label: string; get: (m: M) => string; strong?: boolean; indent?: boolean }) {
  const t = sum(...months.map(get)).toFixed(2);
  return (
    <tr className={cx("border-t border-line/60", strong && "bg-mist font-semibold")}>
      <td className={cx("whitespace-nowrap px-2 py-1", indent && "pl-5 text-stone-600")}>{label}</td>
      {months.map((m) => (
        <td key={m.month} className={cx("whitespace-nowrap px-2 py-1.5 text-right tabular-nums", Number(get(m)) < 0 && "text-red-700")}>
          {Number(get(m)) === 0 ? "–" : formatPln(get(m)).replace(/,\d\d\s/, " ")}
        </td>
      ))}
      <td className={cx("whitespace-nowrap px-2 py-1.5 text-right font-semibold tabular-nums", Number(t) < 0 && "text-red-700")}>{formatPln(t)}</td>
    </tr>
  );
}

export default async function PnlPage({ searchParams }: PageProps<"/finanse/pnl">) {
  const user = await requirePermission("finance.read");
  const sp = await searchParams;
  const year = Number(str(sp.rok) ?? new Date().getFullYear());
  const { db } = await getDb();
  const [months, catLabels] = await Promise.all([pnl(db, year), dictionaryLabels(db, "cost_category")]);
  const total = (f: (m: (typeof months)[number]) => string) => sum(...months.map(f)).toFixed(2);
  const streams = Object.keys(REVENUE_STREAMS) as Stream[];
  const categories = [...new Set(months.flatMap((m) => Object.keys(m.fixed)))];
  const revenue = total((m) => m.revenueTotal);
  const gp = total((m) => m.grossProfit);
  const margin = ratio(gp, revenue);
  const net = total((m) => m.net);

  return (
    <>
      <PageHeader
        title={`Rachunek wyników ${year}`}
        description="Liczony automatycznie z zleceń, sprzedaży kamieni i biżuterii, ekspertyz, serwisu oraz kosztów stałych."
        actions={
          <>
            <ButtonLink href={`?rok=${year - 1}`}>← {year - 1}</ButtonLink>
            <ButtonLink href={`?rok=${year + 1}`}>{year + 1} →</ButtonLink>
            {can(user.role, "export.finance") && <ButtonLink href={`/api/eksport/pnl?rok=${year}`}>Eksport XLSX</ButtonLink>}
          </>
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Przychód netto" value={formatPln(revenue)} />
        <Stat label="Zysk brutto" value={formatPln(gp)} hint={margin ? `marża ${formatPct(margin)}` : undefined} />
        <Stat label="Koszty stałe" value={formatPln(total((m) => m.fixedTotal))} />
        <Stat label="Wynik netto" value={formatPln(net)} />
      </div>
      <MonthChart
        title="Przychód netto i koszty łącznie (zł)"
        series={[
          { label: "Przychód netto", values: months.map((m) => Number(m.revenueTotal)) },
          { label: "Koszty (sprzedaży + stałe)", values: months.map((m) => Number(sum(m.cogsTotal, m.fixedTotal))) },
        ]}
      />
      <div className="mt-4 overflow-x-auto rounded-lg border border-line bg-white">
        <table className="w-full text-xs">
          <thead className="eyebrow border-b border-line bg-mist">
            <tr>
              <th className="px-2 py-2.5 text-left">Pozycja</th>
              {MONTHS.map((m) => (
                <th key={m} className="px-2 py-2.5 text-right">{m}</th>
              ))}
              <th className="px-2 py-2.5 text-right">Razem</th>
            </tr>
          </thead>
          <tbody>
            {streams.map((s) => (
              <Row months={months} key={s} label={REVENUE_STREAMS[s]} get={(m) => m.revenue[s]} indent />
            ))}
            <Row months={months} label="Przychód netto" get={(m) => m.revenueTotal} strong />
            {streams.map((s) => (
              <Row months={months} key={s} label={`Koszt: ${REVENUE_STREAMS[s]}`} get={(m) => m.cogs[s]} indent />
            ))}
            <Row months={months} label="Zysk brutto" get={(m) => m.grossProfit} strong />
            {categories.map((c) => (
              <Row months={months} key={c} label={catLabels[c] ?? c} get={(m) => m.fixed[c] ?? "0"} indent />
            ))}
            <Row months={months} label="Koszty stałe" get={(m) => m.fixedTotal} strong />
            <Row months={months} label="Wynik netto" get={(m) => m.net} strong />
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-stone-500">
        Koszty stałe wprowadzasz w <Link className="underline" href="/finanse/koszty">Koszty stałe</Link>. Skup złota nie jest tu kosztem (to zakup towaru).
      </p>
      {can(user.role, "finance.write") && (
        <Card title="Wpis ręczny (np. przychód spoza systemu)" className="mt-4">
          <ActionForm action={addManualPnlAction} submitLabel="Dodaj">
            <FieldGrid cols={4}>
              <TextField label="Miesiąc" name="month" type="month" required />
              <SelectField label="Rodzaj" name="kind" allowEmpty={false} options={[{ value: "revenue", label: "Przychód" }, { value: "cost", label: "Koszt sprzedaży" }]} />
              <NumberField label="Kwota netto" name="amountNet" suffix="zł" required />
              <TextField label="Opis" name="description" />
            </FieldGrid>
          </ActionForm>
        </Card>
      )}
    </>
  );
}
