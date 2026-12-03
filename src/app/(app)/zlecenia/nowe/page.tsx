import { getDb } from "@/db/client";
import { ActionForm } from "@/components/action-form";
import { Card, PageHeader } from "@/components/ui";
import { requirePermission } from "@/server/auth/dal";
import { can } from "@/server/auth/policy";
import { stageList } from "@/server/common";
import { orderFormOptions } from "@/server/order-options";
import { uuidParam } from "@/server/forms";
import { saveOrderAction } from "../actions";
import { OrderFields } from "../order-fields";

export const metadata = { title: "Nowe zlecenie" };

export default async function NewOrderPage({ searchParams }: PageProps<"/zlecenia/nowe">) {
  const user = await requirePermission("orders.write");
  const { db } = await getDb();
  const [opts, stages] = await Promise.all([orderFormOptions(db, user), stageList(db)]);
  // ?klient= (np. z karty klienta): podpowiedź tylko dla poprawnego UUID klienta z listy – zapis i tak waliduje optUuid.
  const klient = uuidParam((await searchParams).klient);
  const defaultClientId = klient && opts.clients?.some((c) => c.value === klient) ? klient : undefined;
  return (
    <>
      <PageHeader title="Nowe zlecenie pracowni" back={{ href: "/zlecenia", label: "Zlecenia" }} />
      <Card>
        <ActionForm action={saveOrderAction.bind(null, null)} submitLabel="Utwórz zlecenie">
          <OrderFields opts={opts} finance={can(user, "orders.finance")} defaultClientId={defaultClientId} defaultOwnerId={user.id} />
          <fieldset className="rounded border border-stone-200 p-3">
            <legend className="px-1 text-sm font-medium">Etapy produkcji</legend>
            <div className="flex flex-wrap gap-x-5 gap-y-1">
              {stages.map((s) => (
                <label key={s.code} className="flex items-center gap-1.5 text-sm">
                  <input type="checkbox" name="stages[]" value={s.code} defaultChecked={s.active} />
                  {s.label}
                </label>
              ))}
            </div>
          </fieldset>
        </ActionForm>
      </Card>
    </>
  );
}
