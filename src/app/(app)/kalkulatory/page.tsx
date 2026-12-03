import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { requirePermission } from "@/server/auth/dal";

export const metadata = { title: "Kalkulatory" };

const CALCS = [
  { href: "/kalkulatory/pierscionek", title: "Pierścionek na zamówienie", desc: "Warianty I, II i „pracownia”, ocena zysku (zakładka kalkulator)." },
  { href: "/kalkulatory/obraczki", title: "Obrączki ślubne", desc: "Marża w materiale albo ×1,5 na całości (zakładka obrączki)." },
  { href: "/kalkulatory/ekspertyza", title: "Ekspertyza / wycena biżuterii", desc: "Wartość rynkowa, komisowa, lombardowa i odtworzeniowa." },
  { href: "/kalkulatory/kamien", title: "Wycena kamienia do sprzedaży", desc: "Cena detaliczna z mnożnika wg reguł marży (wycena diamentu)." },
  { href: "/kalkulatory/catawiki", title: "Catawiki", desc: "Wypłata ze sprzedaży albo cena wystawienia dla docelowej kwoty." },
  { href: "/kalkulatory/skup", title: "Skup złota", desc: "Cena skupu wg próby i masy, z zapisem transakcji." },
  { href: "/kalkulatory/historia", title: "Zapisane wyceny", desc: "Historia wycen z parametrami z dnia wyceny." },
];

export default async function CalculatorsPage() {
  await requirePermission("calculators.use");
  return (
    <>
      <PageHeader title="Kalkulatory" description="Wszystkie liczą na tych samych kursach, cenach metali i regułach marży." />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {CALCS.map((c) => (
          <Link key={c.href} href={c.href} className="border border-line bg-white p-5 hover:shadow-sm">
            <div className="font-medium">{c.title}</div>
            <div className="mt-1 text-sm text-stone-600">{c.desc}</div>
          </Link>
        ))}
      </div>
    </>
  );
}
