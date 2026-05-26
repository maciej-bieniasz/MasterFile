import { prisma } from "@/lib/prisma";
import EkspertyzyTable from "./EkspertyzyTable";

export default async function EkspertyzyPage() {
  const appraisals = await prisma.appraisal.findMany({ orderBy: { data: "desc" } });
  return <EkspertyzyTable initialData={appraisals} />;
}
