import { prisma } from "@/lib/prisma";
import CenyTable from "./CenyTable";

export default async function CenyPage() {
  const diamonds = await prisma.diamondPrice.findMany({ orderBy: { createdAt: "desc" } });
  return <CenyTable initialData={diamonds} />;
}
