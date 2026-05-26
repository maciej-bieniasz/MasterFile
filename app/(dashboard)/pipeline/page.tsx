import { prisma } from "@/lib/prisma";
import PipelineTable from "./PipelineTable";

export default async function PipelinePage() {
  const orders = await prisma.pipelineOrder.findMany({
    orderBy: { dataZlecenia: "desc" },
  });
  return <PipelineTable initialData={orders} />;
}
