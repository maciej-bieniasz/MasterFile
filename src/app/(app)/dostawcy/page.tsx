import { asc, count, eq, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { stonePurchases, suppliers } from "@/db/schema";
import { ActionForm } from "@/components/action-form";
import { FieldGrid, NumberField, SelectField, TextField } from "@/components/fields";
import { Card, DataTable, PageHeader } from "@/components/ui";
import { formatPln } from "@/lib/format";
import { requirePermission } from "@/server/auth/dal";
import { can } from "@/server/auth/policy";
import { saveSupplierAction } from "./actions";

export const metadata = { title: "Dostawcy" };

const CURRENCY_OPTIONS = ["USD", "EUR", "PLN"].map((c) => ({ value: c, label: c }));

export default async function SuppliersPage() {
  const user = await requirePermission("stones.read");
  const { db } = await getDb();
  const stats = db
    .select({ supplierId: stonePurchases.supplierId, n: count().as("n"), cost: sql<string>`sum(${stonePurchases.costPln})`.as("cost") })
    .from(stonePurchases)
    .groupBy(stonePurchases.supplierId)
    .as("st");
  const rows = await db
    .select({ s: suppliers, n: stats.n, cost: stats.cost })
    .from(suppliers)
    .leftJoin(stats, eq(stats.supplierId, suppliers.id))
    .orderBy(asc(suppliers.name));

  return (
    <>
      <PageHeader title="Dostawcy kamieni" />
      <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
        <DataTable
          rows={rows}
          rowHref={(r) => `/dostawcy/${r.s.id}`}
          columns={[
            { key: "n", label: "Nazwa", render: (r) => r.s.name },
            { key: "c", label: "Waluta", render: (r) => r.s.defaultCurrency },
            { key: "f", label: "Domyślna wysyłka", align: "right", render: (r) => r.s.defaultShippingFee ?? "–" },
            { key: "p", label: "Zakupy", align: "right", render: (r) => r.n ?? 0 },
            { key: "k", label: "Koszt PLN łącznie", align: "right", render: (r) => formatPln(r.cost) },
          ]}
        />
        {can(user.role, "dictionaries.write") && (
          <Card title="Nowy dostawca">
            <ActionForm action={saveSupplierAction.bind(null, null)} submitLabel="Dodaj">
              <FieldGrid cols={2}>
                <TextField label="Nazwa" name="name" required />
                <SelectField label="Waluta" name="defaultCurrency" options={CURRENCY_OPTIONS} allowEmpty={false} defaultValue="USD" />
                <NumberField label="Domyślny koszt wysyłki" name="defaultShippingFee" suffix="w walucie" />
                <TextField label="Notatki" name="notes" />
              </FieldGrid>
            </ActionForm>
          </Card>
        )}
      </div>
    </>
  );
}
