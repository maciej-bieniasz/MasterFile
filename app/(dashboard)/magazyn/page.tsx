import { prisma } from "@/lib/prisma";
import MagazynTable from "./MagazynTable";

export default async function MagazynPage() {
  const [stock, jewelry] = await Promise.all([
    prisma.stockItem.findMany({ orderBy: { dataZamowienia: "desc" } }),
    prisma.jewelryItem.findMany({ orderBy: { createdAt: "desc" } }),
  ]);
  return <MagazynTable stockData={stock} jewelryData={jewelry} />;
}
