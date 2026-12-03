import { ActionForm } from "@/components/action-form";
import { confirmMagicLinkAction } from "../actions";

export const metadata = { title: "Potwierdź logowanie" };

export default async function MagicLinkPage({ searchParams }: PageProps<"/login/link">) {
  const { token } = (await searchParams) as { token?: string };
  return (
    <div className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-4 px-4">
      <h1 className="text-xl font-semibold">Logowanie do Master File</h1>
      {token ? (
        <ActionForm action={confirmMagicLinkAction} submitLabel="Zaloguj się">
          <input type="hidden" name="token" value={token} />
          <p className="text-sm text-stone-600">Kliknij, aby dokończyć logowanie na tym urządzeniu.</p>
        </ActionForm>
      ) : (
        <p className="text-sm text-red-700">Brak tokenu w linku.</p>
      )}
    </div>
  );
}
