import Link from "next/link";
import { AreaMark, NavLinks, type NavItem } from "@/components/nav-links";
import { ThemeToggle } from "@/components/theme-toggle";
import { db } from "@/lib/db";
import { isDemo } from "@/lib/demo";
import type { Role } from "@prisma/client";
import { homePath, type Area } from "@/lib/areas";
import { requireSignedIn } from "@/lib/session";
import { logoutAction } from "../(auth)/actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireSignedIn();

  // ADMIN hears about server errors here (there is no email): a count on "Admin" in the top bar (and on "Log" on /admin).
  const newErrors = user.role === "ADMIN" ? await db.errorEvent.count({ where: { seenAt: null } }) : 0;
  const items = navItems(user.role);
  const roleName = {
    ADMIN: "koordinator (teknik og administration)",
    LEAD: "tovholder (teknik)",
    HELPER: "medhjælper (teknik)",
    ADMINISTRATION: "sekretær (administration)",
  }[user.role];

  return (
    <div className="min-h-dvh">
      {isDemo() && (
        <div className="border-b border-line bg-subtle text-xs text-muted print:hidden">
          <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-x-2 px-4 py-1.5">
            <span>
              Demo · du er {roleName} · opdigtede data, nulstilles hver nat
            </span>
            <form action={logoutAction} className="ml-auto">
              <button className="underline underline-offset-2 hover:text-fg">Skift rolle</button>
            </form>
          </div>
        </div>
      )}
      <header className="sticky top-0 z-10 border-b border-line bg-bg/90 backdrop-blur print:hidden">
        <div className="mx-auto flex h-12 max-w-3xl items-center gap-4 px-4">
          <Link href={homePath(user.role)} className="shrink-0 font-semibold tracking-tight">
            Bagscenen
          </Link>
          {/* Which area you are in, always visible (on phones in the row below). */}
          <div className="hidden shrink-0 sm:block">
            <AreaMark role={user.role} alert={newErrors > 0 ? String(newErrors) : undefined} />
          </div>
          {/* Wide screens: menu inline. */}
          <NavLinks role={user.role} items={items} className="hidden items-center gap-4 whitespace-nowrap sm:flex" />
          <span className="flex-1" />
          <ThemeToggle />
          <Link href="/profil" className="shrink-0 text-muted hover:text-fg">
            Profil
          </Link>
          <form action={logoutAction}>
            <button className="shrink-0 whitespace-nowrap text-muted hover:text-fg">Log ud</button>
          </form>
        </div>
        {/* Phones: the area and the menu get their own row so everything is visible. */}
        <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-x-4 gap-y-1.5 px-4 pb-2.5 sm:hidden">
          <AreaMark role={user.role} alert={newErrors > 0 ? String(newErrors) : undefined} />
          <NavLinks role={user.role} items={items} className="flex flex-wrap gap-x-4 gap-y-1" />
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-6">{children}</main>
    </div>
  );
}

/** Each area's menu; ADMIN works in both and sees the menu of the area the page is in. */
function navItems(role: Role): Record<Area, NavItem[]> {
  const lead = [
    { href: "/admin/arrangementer", label: "Arrangementer" },
    { href: "/admin/bestillinger", label: "Bestillinger" },
    { href: "/admin/brugere", label: "Brugere" },
  ];
  switch (role) {
    case "HELPER":
    case "ADMINISTRATION":
      // No menu: the logo leads to their start page.
      return { teknik: [], administration: [] };
    case "LEAD":
      return { teknik: lead, administration: [] };
    case "ADMIN":
      // No menu: "Admin" sits with the area switch (AreaMark) and its overview links to every page.
      return { teknik: [], administration: [] };
  }
}
