"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Role } from "@prisma/client";
import { areaOf, type Area } from "@/lib/areas";

export type NavItem = { href: string; label: string; alert?: string; exact?: boolean };

const AREA_LABEL: Record<Area, string> = { teknik: "Teknik", administration: "Administration" };
const AREA_HOME: Record<Area, string> = { teknik: "/", administration: "/administration/bestillinger" };

// The two areas look different at a glance: teknik outlined, administration filled.
const markClass = (area: Area) =>
  `inline-flex items-center rounded px-2 py-0.5 text-[11px] font-semibold tracking-wide uppercase ${
    area === "administration" ? "border border-fg bg-fg text-bg" : "border border-fg text-fg"
  }`;

const isAdminPage = (path: string) => path === "/admin" || path.startsWith("/admin/");

/**
 * Which area the page is in. Everyone sees a fixed label; ADMIN, who works in both, gets a switch with a
 * third label, "Admin" (the overview that links to every admin page), in the same style. `alert` is the
 * count of new errors, shown on "Admin".
 */
export function AreaMark({ role, alert, className = "" }: { role: Role; alert?: string; className?: string }) {
  const path = usePathname();
  const area = areaOf(role, path);
  if (role !== "ADMIN") {
    return (
      <span className={`${markClass(area)} ${className}`} title="Det område, du er i">
        {AREA_LABEL[area]}
      </span>
    );
  }
  const current = isAdminPage(path) ? "admin" : area;
  const links = [
    { key: "admin", href: "/admin", label: "Admin", active: markClass("teknik") },
    { key: "teknik", href: AREA_HOME.teknik, label: AREA_LABEL.teknik, active: markClass("teknik") },
    { key: "administration", href: AREA_HOME.administration, label: AREA_LABEL.administration, active: markClass("administration") },
  ];
  return (
    <nav aria-label="Område" className={`flex items-center gap-1 ${className}`}>
      {links.map((l) => (
        <Link
          key={l.key}
          href={l.href}
          aria-current={l.key === current ? "page" : undefined}
          className={l.key === current ? l.active : "rounded border border-transparent px-2 py-0.5 text-[11px] font-semibold tracking-wide text-muted uppercase hover:text-fg"}
        >
          {l.label}
          {l.key === "admin" && alert && (
            <span className="ml-1 rounded-full border border-danger px-1.5 text-[10px] text-danger">
              {alert}
              <span className="sr-only"> nye fejl</span>
            </span>
          )}
        </Link>
      ))}
    </nav>
  );
}

/** The menu of the area the page is in; the current section is highlighted. */
export function NavLinks({ role, items, className = "" }: { role: Role; items: Record<Area, NavItem[]>; className?: string }) {
  const path = usePathname();
  const list = items[areaOf(role, path)];
  if (list.length === 0) return null;
  return (
    <nav className={className} aria-label="Hovedmenu">
      {list.map((i) => {
        const active = path === i.href || (!i.exact && path.startsWith(`${i.href}/`));
        return (
          <Link key={i.href} href={i.href} aria-current={active ? "page" : undefined} className={active ? "text-fg" : "text-muted hover:text-fg"}>
            {i.label}
            {i.alert && (
              <span className="ml-1 rounded-full border border-danger px-1.5 text-[11px] font-semibold text-danger">
                {i.alert}
                <span className="sr-only"> nye fejl</span>
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
