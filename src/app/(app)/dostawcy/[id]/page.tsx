import { desc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import { stonePurchases, suppliers } from "@/db/schema";
import { ActionForm } from "@/components/action-form";
import { FieldGrid, NumberField, SelectField, TextField } from "@/components/fields";
import { Card, DataTable, PageHeader } from "@/components/ui";
import { formatDate, formatPln } from "@/lib/format";
import { requirePermission } from "@/server/auth/dal";
import { can } from "@/server/auth/policy";
import { saveSupplierAction } from "../actions";

const CURRENCY_OPTIONS = ["USD", "EUR", "PLN"].map((c) => ({ value: c, label: c }));

export default async function SupplierPage({ params }: PageProps<"/dostawcy/[id]">) {
  const user = await requirePermission("stones.read");
  const { id } = await params;
  const { db } = await getDb();
  const [s] = await db.select().from(suppliers).where(eq(suppliers.id, id));
  if (!s) notFound();
  const purchases = await db.select().from(stonePurchases).where(eq(stonePurchases.supplierId, id)).orderBy(desc(stonePurchases.purchaseDate)).limit(200);
  return (
    <>
      <PageHeader title={s.name} back={{ href: "/dostawcy", label: "Dostawcy" }} />
      <div className="grid gap-4 lg:grid-cols-[2fr_3fr]">
        <Card title="Dane">
          <ActionForm action={saveSupplierAction.bind(null, s.id)} hideSubmit={!can(user.role, "dictionaries.write")}>
            <FieldGrid cols={2}>
              <TextField label="Nazwa" name="name" defaultValue={s.name} required />
              <SelectField label="Waluta" name="defaultCurrency" options={CURRENCY_OPTIONS} allowEmpty={false} defaultValue={s.defaultCurrency} />
              <NumberField label="Domyślny koszt wysyłki" name="defaultShippingFee" defaultValue={s.defaultShippingFee} />
              <TextField label="Notatki" name="notes" defaultValue={s.notes} />
            </FieldGrid>
          </ActionForm>
        </Card>
        <Card title="Zakupy">
          <DataTable
            rows={purchases}
            rowHref={(p) => `/zakupy/${p.id}`}
            columns={[
              { key: "d", label: "Data", render: (p) => formatDate(p.purchaseDate) },
              { key: "o", label: "Nr zamówienia", render: (p) => p.supplierOrderNo ?? "–" },
              { key: "c", label: "Koszt PLN", align: "right", render: (p) => formatPln(p.costPln) },
            ]}
          />
        </Card>
      </div>
    </>
  );
}
