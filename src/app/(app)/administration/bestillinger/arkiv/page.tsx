import Link from "next/link";
import { RETENTION } from "@/lib/retention-periods";
import { requireAdministration } from "@/lib/session";
import { loadOrders, OrderSection } from "../order-list";

export const metadata = { title: "Arkiv · Computerbestillinger · Bagscenen" };

/** Finished orders. They lose the new employee's details after the retention period. */
export default async function ArchivePage() {
  const user = await requireAdministration();
  const done = await loadOrders(user, ["DELIVERED", "CANCELLED", "CLOSED"]);
  const by = (status: string) => done.filter((o) => o.status === status);

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <Link href="/administration/bestillinger" className="text-xs text-muted hover:text-fg">
          ← Computerbestillinger
        </Link>
        <h1 className="text-xl font-semibold tracking-tight">Arkiv</h1>
        <p className="text-sm text-muted">
          Færdige bestillinger. Den nye medarbejders oplysninger slettes {RETENTION.orderPersonalDataDays} dage efter, at
          bestillingen blev afsluttet.
        </p>
      </div>
      <OrderSection title="Leveret" orders={by("DELIVERED")} empty="Ingen." />
      <OrderSection title="Annulleret" orders={by("CANCELLED")} empty="Ingen." />
      <OrderSection title="Lukket automatisk" orders={by("CLOSED")} empty="Ingen." />
    </div>
  );
}
