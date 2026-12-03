import { and, count, desc, eq, gte, sql, type SQL } from "drizzle-orm";
import { getDb } from "@/db/client";
import { auditLog, users } from "@/db/schema";
import { ACTION_LABELS, formatDiff } from "@/components/audit-trail";
import { DataTable, FilterBar, FilterSelect, PageHeader, Pagination } from "@/components/ui";
import { requirePermission } from "@/server/auth/dal";
import { pageOf, PAGE_SIZE, str } from "@/server/common";

export const metadata = { title: "Historia zmian" };

const ENTITY_LABELS: Record<string, { label: string; href?: string }> = {
  order: { label: "Zlecenie", href: "/zlecenia" },
  client: { label: "Klient", href: "/klienci" },
  stone: { label: "Kamień", href: "/kamienie" },
  purchase: { label: "Zakup", href: "/zakupy" },
  product: { label: "Produkt", href: "/produkty" },
  appraisal: { label: "Ekspertyza", href: "/ekspertyzy" },
  service: { label: "Serwis", href: "/serwis" },
  buyback: { label: "Skup" },
  lead: { label: "Lead", href: "/leady" },
  supplier: { label: "Dostawca", href: "/dostawcy" },
  contractor: { label: "Podwykonawca", href: "/podwykonawcy" },
  user: { label: "Użytkownik" },
  settings: { label: "Ustawienia" },
  margin_rules: { label: "Reguły marży" },
  market_rate: { label: "Kurs / cena metalu" },
  dictionary: { label: "Słownik" },
  production_stage: { label: "Etap produkcji" },
  fixed_cost: { label: "Koszt stały" },
  import: { label: "Import" },
};

export default async function AuditPage({ searchParams }: PageProps<"/audyt">) {
  await requirePermission("audit.read");
  const sp = await searchParams;
  const entity = str(sp.obiekt);
  const user = str(sp.uzytkownik);
  const days = Math.max(1, Math.min(3650, Number(str(sp.dni) ?? 30) || 30));
  const page = pageOf(sp);
  const { db } = await getDb();
  const since = sql`now() - make_interval(days => ${days})`;
  const where: SQL[] = [gte(auditLog.at, since)];
  if (entity) where.push(eq(auditLog.entityType, entity));
  if (user) where.push(eq(auditLog.userId, user));
  const cond = and(...where);
  const [rows, [{ total }], people] = await Promise.all([
    db
      .select({ a: auditLog, who: users.email })
      .from(auditLog)
      .leftJoin(users, eq(users.id, auditLog.userId))
      .where(cond)
      .orderBy(desc(auditLog.at))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    db.select({ total: count() }).from(auditLog).where(cond),
    db.select({ id: users.id, email: users.email }).from(users),
  ]);

  return (
    <>
      <PageHeader title="Historia zmian" description="Kto, kiedy i co zmienił (FR-121). Wpisy są tylko do odczytu." />
      <FilterBar>
        <FilterSelect name="obiekt" label="Obiekt" defaultValue={entity} options={Object.entries(ENTITY_LABELS).map(([value, v]) => ({ value, label: v.label }))} />
        <FilterSelect name="uzytkownik" label="Użytkownik" defaultValue={user} options={people.map((p) => ({ value: p.id, label: p.email }))} />
        <FilterSelect
          name="dni"
          label="Okres"
          defaultValue={String(days)}
          allowEmpty={false}
          options={[
            { value: "1", label: "24 h" },
            { value: "7", label: "7 dni" },
            { value: "30", label: "30 dni" },
            { value: "365", label: "rok" },
            { value: "3650", label: "wszystko" },
          ]}
        />
      </FilterBar>
      <DataTable
        rows={rows}
        columns={[
          { key: "t", label: "Kiedy", render: (r) => <span className="whitespace-nowrap">{r.a.at.toLocaleString("pl-PL", { timeZone: "Europe/Warsaw" })}</span> },
          { key: "u", label: "Kto", render: (r) => r.who ?? "system" },
          {
            key: "o",
            label: "Obiekt",
            render: (r) => {
              const e = ENTITY_LABELS[r.a.entityType];
              const label = `${e?.label ?? r.a.entityType}`;
              return e?.href && /^[0-9a-f-]{36}$/.test(r.a.entityId) ? (
                <a className="underline" href={`${e.href}/${r.a.entityId}`}>
                  {label}
                </a>
              ) : (
                `${label} ${r.a.entityId.length < 40 && !/^[0-9a-f-]{36}$/.test(r.a.entityId) ? r.a.entityId : ""}`
              );
            },
          },
          { key: "a", label: "Akcja", render: (r) => ACTION_LABELS[r.a.action] ?? r.a.action },
          { key: "d", label: "Zmiany", render: (r) => <span className="block max-w-xl break-words text-xs text-stone-600">{formatDiff(r.a.diff)}</span> },
        ]}
      />
      <Pagination page={page} pageSize={PAGE_SIZE} total={total} params={{ obiekt: entity, uzytkownik: user, dni: String(days) }} />
    </>
  );
}
