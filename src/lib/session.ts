import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { gate, type Need, type TeknikRole } from "@/lib/areas";
import { db } from "@/lib/db";

export { hasRole } from "@/lib/areas";

/** Current user from the DB (not just the JWT), or null. Cached per request. */
export const currentUser = cache(async () => {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) return null;
  const user = await db.user.findUnique({
    where: { id },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      phone: true,
      role: true,
      status: true,
      anonymizedAt: true,
      sessionVersion: true,
    },
  });
  // A password change/reset, deactivation or a move between areas bumps the version, ending older sessions.
  if (!user || user.sessionVersion !== (session?.sv ?? 0)) return null;
  return user;
});

export type CurrentUser = NonNullable<Awaited<ReturnType<typeof currentUser>>>;

async function guard(need: Need): Promise<CurrentUser> {
  const user = await currentUser();
  const verdict = gate(user, need);
  if (verdict === "login") redirect("/login");
  if (verdict === "pending") redirect("/afventer");
  if (verdict === "home") redirect("/");
  if (verdict === "notFound" || !user) notFound();
  return user;
}

/** Any approved user, whatever their area (profile, the app shell). */
export const requireSignedIn = () => guard({ area: "any" });

/** Events, shifts, helpers, channel plans, booking links. ADMIN passes; ADMINISTRATION gets 404. */
export const requireTeknik = (minRole: TeknikRole = "HELPER") => guard({ area: "teknik", minRole });

/** Computer orders. ADMINISTRATION and ADMIN pass; HELPER and LEAD get 404. */
export const requireAdministration = () => guard({ area: "administration" });

/** Users and the log. */
export const requireAdmin = () => requireTeknik("ADMIN");
