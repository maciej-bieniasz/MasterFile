import { and, asc, count, eq, ne } from "drizzle-orm";
import { getDb } from "@/db/client";
import { contractors, orderStages, users } from "@/db/schema";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, DataTable, PageHeader } from "@/components/ui";
import { redirect } from "next/navigation";
import { requirePermission } from "@/server/auth/dal";
import { can, seesAllOrders } from "@/server/auth/policy";
import { stageList } from "@/server/common";
import { saveContractorAction } from "../dostawcy/actions";
import { ContractorFields } from "./contractor-fields";

export const metadata = { title: "Podwykonawcy" };

export default async function ContractorsPage() {
  const user = await requirePermission("orders.read");
  // Zbiorczy widok prac podwykonawców – tylko dla osób widzących wszystkie zlecenia.
  if (!seesAllOrders(user)) redirect("/?brak-dostepu=orders.all");
  const { db } = await getDb();
  const stages = await stageList(db);
  const labels = Object.fromEntries(stages.map((s) => [s.code, s.label]));
  const open = db
    .select({ contractorId: orderStages.contractorId, n: count().as("n") })
    .from(orderStages)
    .where(and(ne(orderStages.status, "done"), ne(orderStages.status, "skipped")))
    .groupBy(orderStages.contractorId)
    .as("open");
  const rows = await db
    .select({ c: contractors, open: open.n, login: users.email })
    .from(contractors)
    .leftJoin(open, eq(open.contractorId, contractors.id))
    .leftJoin(users, eq(users.contractorId, contractors.id))
    .orderBy(asc(contractors.name));

  return (
    <>
      <PageHeader title="Podwykonawcy" description="Projektanci 3D, odlewnie, oprawiacze i złotnicy." />
      <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
        <DataTable
          rows={rows}
          rowHref={(r) => `/podwykonawcy/${r.c.id}`}
          columns={[
            { key: "n", label: "Nazwa", render: (r) => r.c.name },
            { key: "s", label: "Specjalizacje", render: (r) => r.c.specialties.map((s) => labels[s] ?? s).join(", ") || "–" },
            { key: "o", label: "Otwarte etapy", align: "right", render: (r) => r.open ?? 0 },
            { key: "l", label: "Portal", render: (r) => (r.login ? <Badge color="green">konto</Badge> : <Badge>brak</Badge>) },
            { key: "a", label: "", render: (r) => (!r.c.active ? <Badge color="red">nieaktywny</Badge> : null) },
          ]}
        />
        {can(user, "dictionaries.write") && (
          <Card title="Nowy podwykonawca">
            <ActionForm action={saveContractorAction.bind(null, null)} submitLabel="Dodaj">
              <ContractorFields stages={stages} showRates />
            </ActionForm>
          </Card>
        )}
      </div>
    </>
  );
}
