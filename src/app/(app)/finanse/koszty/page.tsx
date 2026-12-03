import { getDb } from "@/db/client";
import { ActionForm } from "@/components/action-form";
import { Checkbox, FieldGrid, NumberField, SelectField, TextField } from "@/components/fields";
import { ButtonLink, Card, DataTable, PageHeader } from "@/components/ui";
import { sum } from "@/domain/decimal";
import { formatPln } from "@/lib/format";
import { requirePermission } from "@/server/auth/dal";
import { can } from "@/server/auth/policy";
import { dictionaryLabels, dictionaryOptions, str } from "@/server/common";
import { listFixedCosts } from "@/server/finance";
import { addFixedCostAction, copyRecurringAction, deleteFixedCostAction } from "../actions";

export const metadata = { title: "Koszty stałe" };

const monthLabel = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("pl-PL", { month: "long", year: "numeric" });

export default async function FixedCostsPage({ searchParams }: PageProps<"/finanse/koszty">) {
  const user = await requirePermission("finance.read");
  const sp = await searchParams;
  const year = Number(str(sp.rok) ?? new Date().getFullYear());
  const { db } = await getDb();
  const [rows, cats, labels] = await Promise.all([listFixedCosts(db, year), dictionaryOptions(db, "cost_category"), dictionaryLabels(db, "cost_category")]);
  const write = can(user.role, "finance.write");
  const byMonth = new Map<string, typeof rows>();
  for (const r of rows) byMonth.set(r.month, [...(byMonth.get(r.month) ?? []), r]);

  return (
    <>
      <PageHeader
        title={`Koszty stałe ${year}`}
        description="Wynagrodzenia, czynsz, reklamy, księgowość… Reklamy liczone tylko tutaj (poprawka B15)."
        actions={
          <>
            <ButtonLink href={`?rok=${year - 1}`}>← {year - 1}</ButtonLink>
            <ButtonLink href={`?rok=${year + 1}`}>{year + 1} →</ButtonLink>
          </>
        }
      />
      <div className="grid gap-4 xl:grid-cols-[3fr_2fr]">
        <div className="space-y-4">
          {[...byMonth.entries()].map(([m, list]) => (
            <Card key={m} title={`${monthLabel(m)} · ${formatPln(sum(...list.map((r) => r.amountNet)).toFixed(2))}`}>
              <DataTable
                rows={list}
                columns={[
                  { key: "c", label: "Kategoria", render: (r) => labels[r.category] ?? r.category },
                  { key: "d", label: "Opis", render: (r) => r.description ?? "–" },
                  { key: "r", label: "Cykliczny", render: (r) => (r.recurring ? "tak" : "–") },
                  { key: "a", label: "Netto", align: "right", render: (r) => formatPln(r.amountNet) },
                  {
                    key: "x",
                    label: "",
                    render: (r) =>
                      write ? (
                        <form action={deleteFixedCostAction.bind(null, r.id)}>
                          <button className="text-xs text-red-700 underline">usuń</button>
                        </form>
                      ) : null,
                  },
                ]}
              />
            </Card>
          ))}
          {byMonth.size === 0 && <p className="text-sm text-stone-500">Brak kosztów w {year} r.</p>}
        </div>
        {write && (
          <div className="space-y-4">
            <Card title="Dodaj koszt">
              <ActionForm action={addFixedCostAction} submitLabel="Dodaj">
                <FieldGrid cols={2}>
                  <TextField label="Miesiąc" name="month" type="month" required />
                  <SelectField label="Kategoria" name="category" options={cats} allowEmpty={false} />
                  <NumberField label="Kwota netto" name="amountNet" suffix="zł" required />
                  <NumberField label="Powtórz przez" name="repeatMonths" suffix="mies." defaultValue="1" />
                </FieldGrid>
                <TextField label="Opis" name="description" />
                <Checkbox label="Koszt cykliczny (do kopiowania na kolejne miesiące)" name="recurring" />
              </ActionForm>
            </Card>
            <Card title="Kopiuj koszty cykliczne">
              <ActionForm action={copyRecurringAction} submitLabel="Kopiuj">
                <FieldGrid cols={2}>
                  <TextField label="Z miesiąca" name="from" type="month" required />
                  <TextField label="Do miesiąca" name="to" type="month" required />
                </FieldGrid>
              </ActionForm>
            </Card>
          </div>
        )}
      </div>
    </>
  );
}
