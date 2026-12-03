import { getDb } from "@/db/client";
import { ActionForm } from "@/components/action-form";
import { Fieldset } from "@/components/fields";
import { Card, PageHeader } from "@/components/ui";
import { requirePermission } from "@/server/auth/dal";
import { dictionaryOptions, supplierOptions } from "@/server/common";
import { savePurchaseAction } from "../../kamienie/actions";
import { StoneFields } from "../../kamienie/stone-fields";
import { PurchaseFields } from "../purchase-fields";

export const metadata = { title: "Nowy zakup kamienia" };

export default async function NewPurchasePage() {
  await requirePermission("stones.write");
  const { db } = await getDb();
  const [suppliers, settlement] = await Promise.all([supplierOptions(db), dictionaryOptions(db, "settlement_code")]);
  return (
    <>
      <PageHeader title="Nowy zakup kamienia" back={{ href: "/zakupy", label: "Zakupy" }} />
      <Card>
        <ActionForm action={savePurchaseAction.bind(null, null)} submitLabel="Zapisz zakup">
          <PurchaseFields suppliers={suppliers} settlement={settlement} />
          <Fieldset legend="Kamień (kolejne dodasz na karcie zakupu)">
            <StoneFields prefix="stone_" />
          </Fieldset>
        </ActionForm>
      </Card>
    </>
  );
}
