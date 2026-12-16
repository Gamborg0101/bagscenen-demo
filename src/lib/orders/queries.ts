import "server-only";
import { db } from "@/lib/db";
import type { CurrentUser } from "@/lib/session";
import { ordersFor } from "./access";
import { recommended } from "./catalog";
import { MAC_APPROVAL } from "./shopping-list";

/** The catalog the live shopping list prices from. Inactive items are kept, so the list can mark them. */
export function catalogForForm() {
  return db.catalogItem.findMany({ select: { code: true, webshopName: true, option: true, included: true, noDeliveryDate: true, unitPriceOre: true, active: true } });
}

/** What the order form needs besides the catalog: the standard choices and who can approve a MacBook. */
export async function formChoices(catalog: Awaited<ReturnType<typeof catalogForForm>>) {
  const heads = await db.departmentHead.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true, department: true } });
  return {
    recommended: recommended(catalog),
    heads: heads.map((h) => ({ id: h.id, label: h.department ? `${h.name} (${h.department})` : h.name })),
  };
}

/** An order the user may see, with its lines and notes, or null — same for unknown and forbidden. */
export function findOrder(user: CurrentUser, id: string) {
  return db.computerOrder.findFirst({
    where: { id, ...ordersFor(user) },
    include: {
      lines: { orderBy: { sortKey: "asc" } },
      createdBy: { select: { firstName: true, lastName: true, anonymizedAt: true } },
      orderNotes: { orderBy: { createdAt: "desc" }, include: { author: { select: { firstName: true, lastName: true, anonymizedAt: true } } } },
    },
  });
}

export type OrderWithLines = NonNullable<Awaited<ReturnType<typeof findOrder>>>;

/** "MacBook godkendt af afdelingsleder Navn Navnesen": the stored approvals, with the approver's name when known. */
export function approvalTexts(order: { approvals: string[]; macApprovedBy: string | null }): string[] {
  return order.approvals.map((x) => (x === MAC_APPROVAL && order.macApprovedBy ? `${x} ${order.macApprovedBy}` : x));
}
