import Link from "next/link";
import { buttonClass } from "@/components/styles";
import { db } from "@/lib/db";
import { ordersFor } from "@/lib/orders/access";
import { requireAdministration } from "@/lib/session";
import { loadOrders, OrderSection } from "./order-list";

export const metadata = { title: "Computerbestillinger · Bagscenen" };

/** The orders still in progress, by status; finished ones are in the archive. */
export default async function OrdersPage() {
  const user = await requireAdministration();
  const open = await loadOrders(user, ["DRAFT", "SUBMITTED", "ORDERED"]);
  const archived = await db.computerOrder.count({ where: { ...ordersFor(user), status: { in: ["DELIVERED", "CANCELLED", "CLOSED"] } } });
  const by = (status: string) => open.filter((o) => o.status === status);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight">Computerbestillinger</h1>
        <div className="flex items-center gap-4">
          <Link href="/administration/arrangementer" className="text-sm text-muted hover:text-fg">
            Arrangementer
          </Link>
          <Link href="/administration/bestillinger/arkiv" className="text-sm text-muted hover:text-fg">
            Arkiv ({archived})
          </Link>
          <Link href="/administration/bestillinger/ny" className={buttonClass("primary")}>
            Ny bestilling
          </Link>
        </div>
      </div>

      {open.length === 0 && (
        <p className="text-muted">Ingen bestillinger i gang. Start med “Ny bestilling”, når en ny medarbejder skal have udstyr.</p>
      )}
      {open.length > 0 && (
        <>
          <OrderSection title="Kladder" orders={by("DRAFT")} empty="Ingen kladder." />
          <OrderSection title="Klar til bestilling" orders={by("SUBMITTED")} empty="Ingen venter på at blive bestilt." />
          <OrderSection title="Bestilt" orders={by("ORDERED")} empty="Ingen er bestilt og venter på levering." />
        </>
      )}
    </div>
  );
}
