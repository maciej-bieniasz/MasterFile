import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/server/auth/dal";
import { logoutAction } from "@/app/login/actions";

export default async function PortalLayout({ children }: LayoutProps<"/portal">) {
  const user = await requireUser();
  if (user.role !== "contractor") redirect("/");
  return (
    <div className="min-h-screen">
      <header className="flex items-center justify-between border-b border-line bg-white px-5 py-4">
        <Link href="/portal" className="leading-none">
          <span className="block font-serif text-xl text-ink">Ekspert Diamentów</span>
          <span className="eyebrow mt-1 block">Portal podwykonawcy</span>
        </Link>
        <div className="flex items-center gap-3 text-sm">
          <span className="hidden text-stone-600 sm:inline">{user.name ?? user.email}</span>
          <form action={logoutAction}>
            <button className="text-[11px] font-semibold uppercase tracking-[0.12em] hover:text-taupe-dark">Wyloguj</button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-4 py-6">{children}</main>
    </div>
  );
}
