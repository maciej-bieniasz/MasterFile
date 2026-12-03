import { redirect } from "next/navigation";
import { asc } from "drizzle-orm";
import { getDb } from "@/db/client";
import { users } from "@/db/schema";
import { ActionForm } from "@/components/action-form";
import { currentUser } from "@/server/auth/dal";
import { ROLE_LABELS } from "@/server/auth/policy";
import { devLoginEnabled, googleLoginEnabled, homeFor } from "@/server/auth/users";
import { devLoginAction, requestMagicLinkAction } from "./actions";

export const metadata = { title: "Logowanie" };

const ERRORS: Record<string, string> = {
  google: "Logowanie przez Google nie powiodło się. Spróbuj ponownie.",
  domain: "To konto Google nie ma dostępu. Poproś administratora o zaproszenie.",
  inactive: "Konto jest zablokowane.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const user = await currentUser();
  if (user) redirect(homeFor(user.role));
  const { error } = (await searchParams) as { error?: string };
  const dev = devLoginEnabled();
  const devUsers = dev ? await (await getDb()).db.select().from(users).orderBy(asc(users.role), asc(users.email)) : [];

  return (
    <div className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 px-4">
      <div className="text-center">
        <p className="eyebrow">Master File</p>
        <h1 className="mt-2 text-4xl text-ink">Ekspert Diamentów</h1>
        <p className="mt-2 text-sm text-stone-600">Zaloguj się do panelu pracowni</p>
      </div>
      {error && <p className="border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{ERRORS[error] ?? "Błąd logowania."}</p>}

      {googleLoginEnabled() && (
        <a href="/login/google" className="inline-flex items-center justify-center border border-taupe bg-taupe px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-white transition-colors hover:border-ink hover:bg-ink">
          Zaloguj kontem Google
        </a>
      )}

      <div className="border border-line bg-white p-5">
        <h2 className="mb-3 text-xl text-ink">Link logowania na e-mail</h2>
        <ActionForm action={requestMagicLinkAction} submitLabel="Wyślij link">
          <input name="email" type="email" required placeholder="adres@firma.pl" aria-label="Adres e-mail" className="h-[38px] w-full border border-line bg-white px-3 text-sm focus:border-taupe" />
        </ActionForm>
      </div>

      {dev && (
        <div className="border border-line bg-mist p-5">
          <h2 className="text-xl text-ink">Logowanie lokalne</h2>
          <p className="mb-3 text-xs text-stone-600">Wyłączone w produkcji. Ustawienie AUTH_DEV_LOGIN=true w .env.local.</p>
          <div className="space-y-1">
            {devUsers.map((u) => (
              <form key={u.id} action={devLoginAction}>
                <input type="hidden" name="userId" value={u.id} />
                <button className="w-full border border-line bg-white px-3 py-2 text-left text-sm transition-colors hover:border-taupe">
                  {u.name ?? u.email} <span className="text-xs text-stone-500">· {ROLE_LABELS[u.role]}</span>
                </button>
              </form>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
