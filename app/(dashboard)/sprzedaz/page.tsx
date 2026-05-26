import { prisma } from "@/lib/prisma";
import SalesTable from "./SalesTable";

export default async function SprzedazPage() {
  const sales = await prisma.sale.findMany({ orderBy: { dataZamowienia: "desc" } });
  return <SalesTable initialData={sales} />;
}
