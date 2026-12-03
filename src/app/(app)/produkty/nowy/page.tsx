import { getDb } from "@/db/client";
import { ActionForm } from "@/components/action-form";
import { Card, PageHeader } from "@/components/ui";
import { requirePermission } from "@/server/auth/dal";
import { productFormOptions } from "@/server/common";
import { saveProductAction } from "../actions";
import { ProductFields } from "../product-fields";

export const metadata = { title: "Nowy produkt" };

export default async function NewProductPage() {
  await requirePermission("products.write");
  const { db } = await getDb();
  const opts = await productFormOptions(db);
  return (
    <>
      <PageHeader title="Nowy produkt" description="Koszty kamieni i robocizny dodasz na karcie produktu." back={{ href: "/produkty", label: "Biżuteria" }} />
      <Card>
        <ActionForm action={saveProductAction.bind(null, null)} submitLabel="Dodaj produkt">
          <ProductFields opts={opts} />
        </ActionForm>
      </Card>
    </>
  );
}
