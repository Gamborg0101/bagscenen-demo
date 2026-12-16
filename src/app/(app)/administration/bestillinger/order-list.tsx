import Link from "next/link";
import type { OrderStatus } from "@prisma/client";
import { formatShortDay } from "@/lib/datetime";
import { db } from "@/lib/db";
import { ordersFor } from "@/lib/orders/access";
import { missingForReady, type Answers } from "@/lib/orders/answers";
import { computerText } from "@/lib/orders/labels";
import { formatKr, type Derived } from "@/lib/orders/shopping-list";
import type { CurrentUser } from "@/lib/session";
import { StatusButtons } from "./status-buttons";

/** Orders with these statuses, the soonest start date first (no date last). */
export function loadOrders(user: CurrentUser, statuses: OrderStatus[]) {
  return db.computerOrder.findMany({
    where: { ...ordersFor(user), status: { in: statuses } },
    orderBy: [{ startDate: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }],
    take: 300,
    include: { createdBy: { select: { firstName: true, lastName: true, anonymizedAt: true } } },
  });
}

type Row = Awaited<ReturnType<typeof loadOrders>>[number];

/** One heading per status, so a secretary sees at a glance what waits for her. */
export function OrderSection({ title, orders, empty }: { title: string; orders: Row[]; empty?: string }) {
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-semibold">
        {title} <span className="font-normal text-muted">({orders.length})</span>
      </h2>
      {orders.length === 0 ? (
        empty && <p className="text-sm text-muted">{empty}</p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {orders.map((o) => (
            <OrderRow key={o.id} o={o} />
          ))}
        </ul>
      )}
    </section>
  );
}

function OrderRow({ o }: { o: Row }) {
  const by = o.createdBy && !o.createdBy.anonymizedAt ? `${o.createdBy.firstName} ${o.createdBy.lastName}` : "tidligere bruger";
  return (
    <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:gap-4">
      <Link href={`/administration/bestillinger/${o.id}`} className="min-w-0 flex-1 hover:underline">
        <p className="truncate font-medium">{o.employeeName ?? "Anonymiseret"}</p>
        <p className="truncate text-xs text-muted">
          {[
            o.startDate ? `Starter ${formatShortDay(o.startDate)}` : "Ingen startdato",
            o.derived ? computerText(o.answers as Answers, o.derived as Derived) : "Ikke færdig",
            o.derived && formatKr(o.totalOre),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <p className="truncate text-xs text-muted">Oprettet af {by}</p>
      </Link>
      {!o.anonymizedAt && <StatusButtons orderId={o.id} status={o.status} ready={missingForReady(o).length === 0} size="sm" />}
    </li>
  );
}
