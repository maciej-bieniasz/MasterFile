import Link from "next/link";
import { getDb } from "@/db/client";
import { Badge, cx } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { STAGE_STATUS } from "@/lib/labels";
import { todayIso } from "@/domain/workflow";
import { requirePermission } from "@/server/auth/dal";
import { portalStages } from "@/server/portal";

export const metadata = { title: "Moje zlecenia" };

export default async function PortalPage({ searchParams }: PageProps<"/portal">) {
  const user = await requirePermission("portal.use");
  const { wszystkie } = (await searchParams) as { wszystkie?: string };
  if (!user.contractorId) return <p className="text-sm text-red-700">Konto nie jest powiązane z podwykonawcą. Skontaktuj się z pracownią.</p>;
  const { db } = await getDb();
  const all = await portalStages(db, user.contractorId);
  const showAll = wszystkie === "1";
  const rows = showAll ? all : all.filter((r) => r.st.status !== "done" && r.st.status !== "skipped" && r.o.status !== "cancelled");
  const today = todayIso();

  return (
    <>
      <div className="mb-4 flex items-end justify-between">
        <h1 className="text-xl font-semibold">Moje zlecenia</h1>
        <Link href={showAll ? "/portal" : "/portal?wszystkie=1"} className="text-sm underline">
          {showAll ? "Tylko otwarte" : "Pokaż też zakończone"}
        </Link>
      </div>
      <div className="space-y-2">
        {rows.map((r) => (
          <Link key={r.st.id} href={`/portal/${r.o.id}`} className="block rounded-lg border border-line bg-white p-3 hover:shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium">
                {r.o.number} · {r.label}
              </span>
              <Badge color={STAGE_STATUS[r.st.status].color}>{STAGE_STATUS[r.st.status].label}</Badge>
            </div>
            {r.o.designDescription && <p className="mt-1 line-clamp-2 text-sm text-stone-600">{r.o.designDescription}</p>}
            <p className={cx("mt-1 text-xs", r.st.dueDate && r.st.dueDate < today && r.st.status !== "done" ? "font-medium text-red-700" : "text-stone-500")}>
              Termin etapu: {formatDate(r.st.dueDate)}
            </p>
          </Link>
        ))}
        {rows.length === 0 && <p className="text-sm text-stone-500">Brak przypisanych etapów.</p>}
      </div>
    </>
  );
}
