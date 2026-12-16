import "server-only";
import type { Prisma } from "@prisma/client";
import type { CurrentUser } from "@/lib/session";

/**
 * Which orders a user of the administration area reaches. Every secretary sees and handles every order, so a
 * colleague can take over (the list shows who made each one; the log who changed it). The area guard
 * (requireAdministration) keeps everyone else out. Use in every order query, so the rule lives in one place.
 */
export function ordersFor(user: Pick<CurrentUser, "id">): Prisma.ComputerOrderWhereInput {
  void user;
  return {};
}
