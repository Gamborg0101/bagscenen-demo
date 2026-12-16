// The two areas of the app and who may enter them. Pure, so the rules can be tested.
// HELPER and LEAD work in teknik (events and shifts), ADMINISTRATION (department secretaries) in
// administration (computer orders), and ADMIN in both.
import type { Role, UserStatus } from "@prisma/client";

export type Area = "teknik" | "administration";
export type TeknikRole = Exclude<Role, "ADMINISTRATION">;

const TEKNIK_RANK: Record<TeknikRole, number> = { HELPER: 0, LEAD: 1, ADMIN: 2 };

export const inTeknik = (role: Role): role is TeknikRole => role !== "ADMINISTRATION";
export const inAdministration = (role: Role) => role === "ADMINISTRATION" || role === "ADMIN";

/** Teknik rank check. Always false for ADMINISTRATION, which is not on the teknik ladder. */
export function hasRole(role: Role, minRole: TeknikRole): boolean {
  return inTeknik(role) && TEKNIK_RANK[role] >= TEKNIK_RANK[minRole];
}

/** Where the logo leads (and `/` for secretaries). ADMIN lands on the overview; `/` stays teknik's home. */
export function homePath(role: Role): string {
  if (role === "ADMINISTRATION") return "/administration/bestillinger";
  return role === "ADMIN" ? "/admin" : "/";
}

/** The area a page belongs to for this user: ADMIN is in whichever area the page is in. */
export function areaOf(role: Role, path: string): Area {
  if (role === "ADMINISTRATION") return "administration";
  if (role !== "ADMIN") return "teknik";
  return path === "/administration" || path.startsWith("/administration/") ? "administration" : "teknik";
}

export type Need = { area: "any" } | { area: "teknik"; minRole: TeknikRole } | { area: "administration" };
export type GateUser = { role: Role; status: UserStatus; anonymizedAt: Date | null } | null;

/**
 * What to do with a request: let it through, send the user to log in / wait for approval / home,
 * or answer 404 (a page of the other area — same answer as for something that doesn't exist).
 */
export function gate(user: GateUser, need: Need): "ok" | "login" | "pending" | "home" | "notFound" {
  if (!user || user.anonymizedAt || user.status === "DISABLED") return "login";
  if (user.status === "PENDING") return "pending";
  if (need.area === "any") return "ok";
  if (need.area === "administration") return inAdministration(user.role) ? "ok" : "notFound";
  if (!inTeknik(user.role)) return "notFound";
  return hasRole(user.role, need.minRole) ? "ok" : "home";
}
