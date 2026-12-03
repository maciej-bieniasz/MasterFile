import { getDb } from "@/db/client";
import { PageHeader } from "@/components/ui";
import { requirePermission } from "@/server/auth/dal";
import { clientOptions } from "@/server/clients";
import { RingQuoteForm } from "./ring-form";

export const metadata = { title: "Wycena pierścionka" };

export default async function RingQuotePage() {
  const user = await requirePermission("calculators.use");
  const { db } = await getDb();
  const clients = await clientOptions(db, user);
  return (
    <>
      <PageHeader
        title="Wycena pierścionka na zamówienie"
        description="Odpowiednik kalkulatora z arkusza (warianty I, II i „pracownia”). Kurs i cena złota z aktualnych parametrów, mnożniki z obowiązującej wersji reguł marży."
        back={{ href: "/kalkulatory", label: "Kalkulatory" }}
      />
      <RingQuoteForm clients={clients} />
    </>
  );
}
