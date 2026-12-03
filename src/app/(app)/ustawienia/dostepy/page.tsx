import { getDb } from "@/db/client";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, PageHeader } from "@/components/ui";
import { listUsers } from "@/server/admin";
import { accessMatrixRows } from "@/server/access";
import { requirePermission } from "@/server/auth/dal";
import { saveAccessAction } from "../actions";

export const metadata = { title: "Dostępy pracowników" };

/** Macierz: wiersze – zakładki menu (i uprawnienia bez zakładki), kolumny – pracownicy. */
export default async function AccessPage() {
  await requirePermission("users.manage");
  const { db } = await getDb();
  const staff = (await listUsers(db)).filter((u) => u.role === "staff");
  const rows = accessMatrixRows();
  const sections = [...new Set(rows.map((r) => r.section))];
  return (
    <>
      <PageHeader
        title="Dostępy pracowników"
        description="Zaznacz, które zakładki widzi każdy pracownik. Zmiana działa od razu po zapisaniu. Administrator widzi wszystko."
      />
      <Card>
        {staff.length === 0 ? (
          <p className="text-sm text-stone-600">Brak kont pracowników. Dodaj je w Ustawieniach → Użytkownicy.</p>
        ) : (
          <ActionForm action={saveAccessAction} submitLabel="Zapisz dostępy">
            {staff.map((u) => (
              <input key={u.id} type="hidden" name="users[]" value={u.id} />
            ))}
            <p className="mb-3 text-xs text-stone-600">
              Zakładki opisane „razem z …” korzystają z tego samego uprawnienia – włączają się i wyłączają razem ze wskazaną zakładką.
            </p>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-line text-left">
                    <th className="py-2 pr-4 font-medium">Zakładka</th>
                    {staff.map((u) => (
                      <th key={u.id} className="px-2 py-2 text-center font-medium">
                        <span className="block max-w-[9rem] truncate" title={u.email}>
                          {u.name ?? u.email}
                        </span>
                        {!u.active && <Badge color="gray">zablokowane</Badge>}
                      </th>
                    ))}
                  </tr>
                </thead>
                {sections.map((s) => (
                  <tbody key={s}>
                    <tr>
                      <th colSpan={staff.length + 1} className="eyebrow pb-1 pt-4 text-left">
                        {s}
                      </th>
                    </tr>
                    {rows
                      .filter((r) => r.section === s)
                      .map((r) => (
                        <tr key={r.href ?? r.permission} className="border-b border-line/60">
                          <td className="py-1.5 pr-4">
                            {r.label}
                            {r.desc && <span className="block text-xs text-stone-500">{r.desc}</span>}
                          </td>
                          {staff.map((u) => (
                            <td key={u.id} className="px-2 py-1.5 text-center">
                              {r.linkedTo ? (
                                <span className="text-xs text-stone-500">razem z „{r.linkedTo}”</span>
                              ) : (
                                <input
                                  type="checkbox"
                                  name={`perm:${u.id}`}
                                  value={r.permission}
                                  defaultChecked={u.permissions.includes(r.permission)}
                                  aria-label={`${r.label} – ${u.name ?? u.email}`}
                                  className="h-4 w-4"
                                />
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                  </tbody>
                ))}
              </table>
            </div>
          </ActionForm>
        )}
      </Card>
    </>
  );
}
