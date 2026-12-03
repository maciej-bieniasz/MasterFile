import { getDb } from "@/db/client";
import { ActionForm } from "@/components/action-form";
import { Checkbox } from "@/components/fields";
import { Card, DataTable, PageHeader } from "@/components/ui";
import { formatPln } from "@/lib/format";
import { requirePermission } from "@/server/auth/dal";
import { repriceProducts } from "@/server/products";
import { repriceAction } from "../actions";

export const metadata = { title: "Przeliczenie cen produktów" };

export default async function RepricePage() {
  await requirePermission("products.write");
  const { db } = await getDb();
  let rows: Awaited<ReturnType<typeof repriceProducts>> = [];
  let error: string | null = null;
  try {
    rows = await repriceProducts(db, null, { apply: false, updatePrices: false });
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }
  return (
    <>
      <PageHeader
        title="Przeliczenie produktów wg bieżącej ceny złota"
        description="Zastępuje ręczne „Zaktualizować ceny zakupu złota!”. Podgląd poniżej niczego nie zmienia."
        back={{ href: "/produkty", label: "Biżuteria" }}
      />
      {error ? (
        <p className="border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>
      ) : (
        <>
          <DataTable
            rows={rows}
            rowHref={(r) => `/produkty/${r.id}`}
            columns={[
              { key: "n", label: "Produkt", render: (r) => r.name },
              { key: "oc", label: "Koszt dotąd", align: "right", render: (r) => formatPln(r.oldCost) },
              { key: "nc", label: "Koszt teraz", align: "right", render: (r) => formatPln(r.newCost) },
              { key: "op", label: "Cena brutto", align: "right", render: (r) => formatPln(r.oldPrice) },
              { key: "sp", label: "Sugerowana", align: "right", render: (r) => formatPln(r.suggested) },
            ]}
          />
          <Card className="mt-4">
            <ActionForm action={repriceAction} submitLabel="Zastosuj" confirm="Zapisać nowe koszty (i ewentualnie ceny) produktów na stanie?">
              <Checkbox label="Ustaw też cenę sprzedaży na sugerowaną" name="updatePrices" hint="Zmiana trafi do historii cen. Bez zaznaczenia aktualizowany jest tylko koszt." />
            </ActionForm>
          </Card>
        </>
      )}
    </>
  );
}
