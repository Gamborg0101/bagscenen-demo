import type { Role, UserStatus } from "@prisma/client";

type Actor = { id: string; role: Role };
type Target = { id: string; role: Role; status: UserStatus };

/**
 * LEADs may only manage approved helpers; ADMINs may manage anyone except themselves. A pending signup
 * belongs to ADMIN alone: it may yet be approved into administration.
 */
export function canManageUser(actor: Actor, target: Target): boolean {
  if (actor.id === target.id) return false;
  if (actor.role === "ADMIN") return true;
  return actor.role === "LEAD" && target.role === "HELPER" && target.status !== "PENDING";
}
