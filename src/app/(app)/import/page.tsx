import { desc } from "drizzle-orm";
import { getDb } from "@/db/client";
import { importBatches } from "@/db/schema";
import { Card, DataTable, PageHeader } from "@/components/ui";
import { requirePermission } from "@/server/auth/dal";
import { ImportForm } from "./import-form";

export const metadata = { title: "Import arkusza" };

const STATUS: Record<string, string> = { done: "zakończony", rejected: "odrzucony (duplikat)" };

export default async function ImportPage() {
  await requirePermission("import");
  const { db } = await getDb();
  const batches = await db.select().from(importBatches).orderBy(desc(importBatches.createdAt)).limit(20);
  return (
    <>
      <PageHeader
        title="Import arkusza Master File"
        description="Jednorazowe przeniesienie danych z eksportu .xlsx. Zakładki prywatne (tato, umowa zlecenie, subskrypcje) i notatkowe są pomijane."
      />
      <ImportForm />
      <Card title="Historia importów" className="mt-4">
        <DataTable
          rows={batches}
          empty="Brak importów."
          columns={[
            { key: "d", label: "Kiedy", render: (b) => b.createdAt.toLocaleString("pl-PL", { timeZone: "Europe/Warsaw" }) },
            { key: "f", label: "Plik", render: (b) => b.filename },
            { key: "m", label: "Tryb", render: (b) => (b.mode === "commit" ? "zapis" : "próba") },
            { key: "s", label: "Status", render: (b) => STATUS[b.status] ?? b.status },
            { key: "h", label: "Hash", render: (b) => <span className="font-mono text-xs">{b.fileHash.slice(0, 10)}</span> },
          ]}
        />
      </Card>
    </>
  );
}
