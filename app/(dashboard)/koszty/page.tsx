import { prisma } from "@/lib/prisma";
import KosztyTable from "./KosztyTable";

export default async function KosztyPage() {
  const expenses = await prisma.expense.findMany({ orderBy: { dataZakupu: "desc" } });
  return <KosztyTable initialData={expenses} />;
}
