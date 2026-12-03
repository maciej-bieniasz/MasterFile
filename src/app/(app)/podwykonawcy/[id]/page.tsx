import { and, desc, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { contractors, orderStages, productionStages, users, workshopOrders } from "@/db/schema";
import { ActionForm } from "@/components/action-form";
import { Badge, ButtonLink, Card, DataTable, PageHeader } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { STAGE_STATUS } from "@/lib/labels";
import { requirePermission } from "@/server/auth/dal";
import { can, seesAllOrders } from "@/server/auth/policy";
import { stageList } from "@/server/common";
import { saveContractorAction } from "../../dostawcy/actions";
import { ContractorFields } from "../contractor-fields";
import { ordersOwnerFilter } from "@/server/order-access";

export default async function ContractorPage({ params }: PageProps<"/podwykonawcy/[id]">) {
  const user = await requirePermission("orders.read");
  // Zbiorczy widok prac podwykonawców – tylko dla osób widzących wszystkie zlecenia.
  if (!seesAllOrders(user)) redirect("/?brak-dostepu=orders.all");
  const { id } = await params;
  const { db } = await getDb();
  const [c] = await db.select().from(contractors).where(eq(contractors.id, id));
  if (!c) notFound();
  const stages = await stageList(db);
  const owner = ordersOwnerFilter(user);
  const [account] = await db.select().from(users).where(eq(users.contractorId, id));
  const work = await db
    .select({ st: orderStages, o: workshopOrders, label: productionStages.label })
    .from(orderStages)
    .innerJoin(workshopOrders, eq(workshopOrders.id, orderStages.orderId))
    .innerJoin(productionStages, eq(productionStages.code, orderStages.stage))
    .where(and(eq(orderStages.contractorId, id), owner ? eq(workshopOrders.ownerId, owner) : undefined))
    .orderBy(desc(workshopOrders.orderDate))
    .limit(200);
  const admin = can(user, "dictionaries.write");

  return (
    <>
      <PageHeader
        title={c.name}
        back={{ href: "/podwykonawcy", label: "Podwykonawcy" }}
        actions={can(user, "users.manage") && !account ? <ButtonLink href={`/ustawienia/uzytkownicy?podwykonawca=${c.id}`}>Utwórz konto do portalu</ButtonLink> : null}
      />
      <div className="grid gap-4 lg:grid-cols-[2fr_3fr]">
        <Card title="Dane">
          <ActionForm action={saveContractorAction.bind(null, c.id)} hideSubmit={!admin}>
            <ContractorFields c={c} stages={stages} showRates={admin} />
          </ActionForm>
          <p className="mt-3 text-sm text-stone-600">
            Konto w portalu: {account ? <span className="font-medium">{account.email}{!account.active && " (zablokowane)"}</span> : "brak"}
          </p>
        </Card>
        <Card title="Etapy zleceń">
          <DataTable
            rows={work}
            columns={[
              { key: "o", label: "Zlecenie", render: (r) => <Link className="underline" href={`/zlecenia/${r.o.id}`}>{r.o.number}</Link> },
              { key: "e", label: "Etap", render: (r) => r.label },
              { key: "s", label: "Status", render: (r) => <Badge color={STAGE_STATUS[r.st.status].color}>{STAGE_STATUS[r.st.status].label}</Badge> },
              { key: "d", label: "Termin", render: (r) => formatDate(r.st.dueDate) },
            ]}
          />
        </Card>
      </div>
    </>
  );
}
