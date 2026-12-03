import { getDb } from "@/db/client";
import { ActionForm } from "@/components/action-form";
import { Checkbox, FieldGrid, SelectField, TextField } from "@/components/fields";
import { Badge, Card, PageHeader } from "@/components/ui";
import { listUsers } from "@/server/admin";
import { requirePermission } from "@/server/auth/dal";
import { DEFAULT_STAFF_PERMISSIONS, PERMISSIONS, ROLE_LABELS } from "@/server/auth/policy";
import { contractorOptions, str } from "@/server/common";
import { saveUserAction } from "../actions";

export const metadata = { title: "Użytkownicy" };

/** Uprawnienia pracownika (dla admina i podwykonawcy ignorowane). */
function PermissionFields({ selected }: { selected: readonly string[] }) {
  return (
    <fieldset className="rounded-md border border-line p-3">
      <legend className="px-1 text-xs font-medium text-stone-600">Uprawnienia (tylko rola Pracownik)</legend>
      <input type="hidden" name="permissions[]" value="" />
      <div className="grid gap-2 sm:grid-cols-2">
        {PERMISSIONS.map((p) => (
          <label key={p.key} className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="permissions[]" value={p.key} defaultChecked={selected.includes(p.key)} className="mt-0.5 h-4 w-4" />
            <span>
              {p.label}
              <span className="block text-xs text-stone-500">{p.desc}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const ROLE_OPTIONS = (["admin", "staff", "contractor"] as const).map((r) => ({ value: r, label: ROLE_LABELS[r] }));

export default async function UsersPage({ searchParams }: PageProps<"/ustawienia/uzytkownicy">) {
  const me = await requirePermission("users.manage");
  const sp = await searchParams;
  const preContractor = str(sp.podwykonawca);
  const { db } = await getDb();
  const [users, contractors] = await Promise.all([listUsers(db), contractorOptions(db)]);

  return (
    <>
      <PageHeader
        title="Użytkownicy"
        description="Pracownicy logują się kontem Google (domena firmowa) albo linkiem e-mail; podwykonawcy linkiem e-mail i widzą tylko swoje etapy."
      />
      <div className="grid gap-4 xl:grid-cols-[3fr_2fr]">
        <div className="space-y-2">
          {users.map((u) => (
            <details key={u.id} className="rounded-lg border border-line bg-white p-3">
              <summary className="flex cursor-pointer flex-wrap items-center gap-2 text-sm">
                <span className="font-medium">{u.name ?? u.email}</span>
                <span className="text-stone-500">{u.email}</span>
                <Badge color={u.role === "admin" ? "violet" : u.role === "staff" ? "blue" : "amber"}>{ROLE_LABELS[u.role]}</Badge>
                {!u.active && <Badge color="red">zablokowany</Badge>}
                {u.id === me.id && <Badge>to Ty</Badge>}
                <span className="text-xs text-stone-500">
                  ostatnie logowanie: {u.lastLoginAt ? u.lastLoginAt.toLocaleString("pl-PL", { timeZone: "Europe/Warsaw" }) : "nigdy"}
                </span>
              </summary>
              <ActionForm action={saveUserAction.bind(null, u.id)} className="mt-3 space-y-3">
                <FieldGrid cols={3}>
                  <TextField label="Imię i nazwisko" name="name" defaultValue={u.name} />
                  <SelectField label="Rola" name="role" options={ROLE_OPTIONS} defaultValue={u.role} allowEmpty={false} />
                  <SelectField label="Podwykonawca (dla roli podwykonawcy)" name="contractorId" options={contractors} defaultValue={u.contractorId} />
                </FieldGrid>
                <Checkbox label="Aktywny" name="active" defaultChecked={u.active} hint="Zablokowanie lub zmiana roli wylogowuje ze wszystkich urządzeń." />
                <PermissionFields selected={u.permissions} />
              </ActionForm>
            </details>
          ))}
        </div>
        <Card title="Nowe konto">
          <ActionForm action={saveUserAction.bind(null, null)} submitLabel="Utwórz konto">
            <TextField label="E-mail" name="email" type="email" required />
            <TextField label="Imię i nazwisko" name="name" />
            <SelectField label="Rola" name="role" options={ROLE_OPTIONS} defaultValue={preContractor ? "contractor" : "staff"} allowEmpty={false} />
            <SelectField label="Podwykonawca" name="contractorId" options={contractors} defaultValue={preContractor} hint="wymagane dla roli podwykonawcy" />
            <PermissionFields selected={DEFAULT_STAFF_PERMISSIONS} />
            <input type="hidden" name="active" value="on" />
          </ActionForm>
        </Card>
      </div>
    </>
  );
}
