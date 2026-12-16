import Link from "next/link";
import { db } from "@/lib/db";
import { priceCheckDue } from "@/lib/orders/catalog";
import { requireAdmin } from "@/lib/session";

export const metadata = { title: "Admin · Bagscenen" };

type Item = { href: string; label: string; text: string; alert?: string };

/** ADMIN's starting point for both areas: what each page is for, and what needs attention. */
export default async function AdminHome() {
  await requireAdmin();
  const [pending, newErrors, catalog, openOrders, heads] = await Promise.all([
    db.user.count({ where: { status: "PENDING" } }),
    db.errorEvent.count({ where: { seenAt: null } }),
    db.catalogItem.findMany({ where: { active: true }, select: { priceCheckedAt: true, noDeliveryDate: true, helperFlag: true } }),
    db.computerOrder.count({ where: { status: { in: ["DRAFT", "SUBMITTED", "ORDERED"] } } }),
    db.departmentHead.count({ where: { active: true } }),
  ]);
  const stale = catalog.filter((c) => priceCheckDue(c.priceCheckedAt)).length;
  const undeliverable = catalog.filter((c) => c.noDeliveryDate).length;
  const flagged = catalog.filter((c) => c.helperFlag).length;

  const teknik: Item[] = [
    { href: "/admin/arrangementer", label: "Arrangementer", text: "Opret og bemand arrangementer." },
    { href: "/admin/bestillinger", label: "Bestillinger", text: "Links, hvor arrangører beskriver deres arrangement." },
    { href: "/admin/brugere", label: "Brugere", text: "Godkend nye brugere, og vælg teknik eller administration.", alert: pending ? `${pending} venter` : undefined },
    { href: "/admin/log", label: "Log", text: "Hvem har gjort hvad, fejl i appen og oprydning.", alert: newErrors ? `${newErrors} nye fejl` : undefined },
  ];
  const administration: Item[] = [
    { href: "/administration/arrangementer", label: "Arrangementer (sekretariat)", text: "Sekretariatets arrangementer: forplejning, økonomi og arrangør." },
    { href: "/administration/bestillinger", label: "Computerbestillinger", text: `${openOrders} i gang.` },
    {
      href: "/administration/katalog",
      label: "Katalog",
      text: "Priser og produkter i bestillingerne.",
      alert: [flagged && `${flagged} fra pristjekket`, stale && `${stale} priser skal tjekkes`, undeliverable && `${undeliverable} uden leveringsdato`].filter(Boolean).join(" · ") || undefined,
    },
    {
      href: "/administration/afdelingsledere",
      label: "Afdelingsledere",
      text: "Hvem der kan godkende en MacBook.",
      alert: heads === 0 ? "Listen er tom" : undefined,
    },
  ];

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold tracking-tight">Admin</h1>
      <div className="grid gap-6 sm:grid-cols-2">
        <Column title="Teknik" items={teknik} />
        <Column title="Administration" items={administration} />
      </div>
    </div>
  );
}

function Column({ title, items }: { title: string; items: Item[] }) {
  return (
    <section className="space-y-2" aria-labelledby={`col-${title}`}>
      <h2 id={`col-${title}`} className="text-xs font-medium tracking-wide text-muted uppercase">
        {title}
      </h2>
      <ul className="divide-y divide-line rounded-lg border border-line">
        {items.map((i) => (
          <li key={i.href}>
            <Link href={i.href} className="block space-y-0.5 p-3 hover:bg-subtle">
              <span className="font-medium">{i.label}</span>
              <span className="block text-sm text-muted">{i.text}</span>
              {i.alert && <span className="block text-sm text-danger">{i.alert}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
