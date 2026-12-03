import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/server/auth/dal";
import { ROLE_LABELS, seesDashboard } from "@/server/auth/policy";
import { homePath, visibleNav } from "@/server/nav";
import { logoutAction } from "@/app/login/actions";
import { NavLinks } from "./nav-links";
import { AppShell } from "./app-shell";
import { NAV_COOKIE } from "@/lib/nav";
import { cookies } from "next/headers";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  if (user.role === "contractor") redirect("/portal");

  const groups = visibleNav(user);

  const collapsed = (await cookies()).get(NAV_COOKIE)?.value === "collapsed";

  return (
    <AppShell
      initialCollapsed={collapsed}
      admin={user.role === "admin"}
      brand={
        <Link href={homePath(user) ?? "/"} className="group block leading-none">
          <span className="block font-serif text-[22px] text-ink transition-colors group-hover:text-taupe-dark">Ekspert Diamentów</span>
          <span className="eyebrow mt-1.5 block">Master File</span>
        </Link>
      }
      nav={
        <NavLinks
          groups={groups}
          dashboard={seesDashboard(user)}
          footer={
            <div className="mt-6 border-t border-line px-3 pt-4 text-xs text-stone-600">
              <div className="truncate font-semibold text-ink">{user.name ?? user.email}</div>
              <div className="eyebrow mt-0.5">{ROLE_LABELS[user.role]}</div>
              <form action={logoutAction}>
                <button className="mt-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink underline-offset-4 hover:text-taupe-dark hover:underline">
                  Wyloguj
                </button>
              </form>
            </div>
          }
        />
      }
    >
      {children}
    </AppShell>
  );
}
