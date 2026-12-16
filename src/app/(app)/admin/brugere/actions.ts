"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Role } from "@prisma/client";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { appUrl } from "@/lib/url";
import { canManageUser } from "@/lib/permissions";
import { requireAdmin, requireTeknik, type CurrentUser } from "@/lib/session";
import { generateToken, hashToken } from "@/lib/tokens";
import { anonymizeUser } from "@/lib/users";
import { isDemoAccount } from "@/lib/demo";
import { eventTimeWhere } from "@/lib/events/response";

const RESET_TTL_MS = 24 * 60 * 60 * 1000;
const idSchema = z.cuid();

/** The user to act on, or null if the id is bad, the user is gone/anonymised (maybe since the page loaded) or not the actor's to manage. */
async function loadTarget(actor: CurrentUser, rawId: unknown) {
  const id = idSchema.safeParse(rawId);
  if (!id.success) return null;
  const target = await db.user.findUnique({ where: { id: id.data } });
  if (!target || target.anonymizedAt || !canManageUser(actor, target)) return null;
  return target;
}

/** Refused: show the list as it is now (the user may have changed since the page loaded). */
const refresh = () => revalidatePath("/admin/brugere");

/** A reset link was made for the account as it was; after a role or approval change it must not open the new account. */
const expireResetLinks = (userId: string) =>
  db.passwordResetToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: new Date() } });

/** Only ADMIN approves signups, and picks the area: teknik (as a helper) or administration. */
export async function approveUser(formData: FormData) {
  const actor = await requireAdmin();
  const target = await loadTarget(actor, formData.get("userId"));
  const parsedArea = z.enum(["teknik", "administration"]).safeParse(formData.get("area") ?? "teknik");
  if (!target || !parsedArea.success || target.status !== "PENDING") return refresh();
  const area = parsedArea.data;
  await db.$transaction([
    db.user.update({
      where: { id: target.id },
      data: area === "administration" ? { status: "ACTIVE", role: "ADMINISTRATION", sessionVersion: { increment: 1 } } : { status: "ACTIVE" },
    }),
    expireResetLinks(target.id),
  ]);
  await audit(actor.id, "user.approve", "User", target.id);
  if (area === "administration") await audit(actor.id, "user.area.administration", "User", target.id);
  revalidatePath("/admin/brugere");
}

/** Rejecting a pending signup deletes it entirely — no reason to keep the data. */
export async function rejectUser(formData: FormData) {
  const actor = await requireAdmin();
  const target = await loadTarget(actor, formData.get("userId"));
  if (!target) return refresh();
  if (isDemoAccount(target.id)) return;
  if (target.status !== "PENDING") return;
  await db.user.delete({ where: { id: target.id } });
  await audit(actor.id, "user.reject", "User", target.id);
  revalidatePath("/admin/brugere");
}

export async function setUserStatus(formData: FormData) {
  const actor = await requireTeknik("LEAD");
  const target = await loadTarget(actor, formData.get("userId"));
  if (!target) return refresh();
  if (isDemoAccount(target.id)) return;
  const parsedStatus = z.enum(["ACTIVE", "DISABLED"]).safeParse(formData.get("status"));
  if (!parsedStatus.success || target.status === "PENDING") return;
  const status = parsedStatus.data;
  await db.user.update({
    where: { id: target.id },
    data: status === "DISABLED" ? { status, disabledAt: new Date(), sessionVersion: { increment: 1 } } : { status, disabledAt: null },
  });
  await audit(actor.id, status === "DISABLED" ? "user.disable" : "user.enable", "User", target.id);
  revalidatePath("/admin/brugere");
}

export type RoleState = { error?: string; refusedAt?: number };

/** ADMIN only. Moving someone into administration waits until they are off every upcoming event. */
export async function setUserRole(_prev: RoleState, formData: FormData): Promise<RoleState> {
  const actor = await requireAdmin();
  const target = await loadTarget(actor, formData.get("userId"));
  if (!target) {
    refresh();
    return { error: "Du kan ikke ændre denne brugers rolle.", refusedAt: Date.now() };
  }
  if (isDemoAccount(target.id)) return { error: "Demo-konti kan ikke skifte rolle.", refusedAt: Date.now() };
  const parsedRole = z.enum(["ADMIN", "LEAD", "HELPER", "ADMINISTRATION"]).safeParse(formData.get("role"));
  if (!parsedRole.success) return { error: "Ugyldig rolle.", refusedAt: Date.now() };
  const role: Role = parsedRole.data;
  if (role === target.role) return {};

  if (role === "ADMINISTRATION") {
    const onEvents = await db.invitation.count({
      where: { userId: target.id, status: { in: ["PENDING", "ACCEPTED"] }, event: eventTimeWhere("upcoming") },
    });
    if (onEvents > 0) return { error: "Tag brugeren af kommende arrangementer først.", refusedAt: Date.now() };
  }

  await db.$transaction([
    // A new area ends existing sessions, so nothing obtained for the old account carries over.
    db.user.update({
      where: { id: target.id },
      data: { role, ...((role === "ADMINISTRATION") !== (target.role === "ADMINISTRATION") && { sessionVersion: { increment: 1 } }) },
    }),
    expireResetLinks(target.id),
    // A declined answer on an upcoming event must not let a coordinator put a secretary on shifts later.
    ...(role === "ADMINISTRATION"
      ? [db.invitation.deleteMany({ where: { userId: target.id, status: "DECLINED", event: eventTimeWhere("upcoming") } })]
      : []),
  ]);
  await audit(actor.id, `user.role.${role.toLowerCase()}`, "User", target.id);
  const wasAdministration = target.role === "ADMINISTRATION";
  const isAdministration = role === "ADMINISTRATION";
  if (wasAdministration !== isAdministration) {
    await audit(actor.id, isAdministration ? "user.area.administration" : "user.area.teknik", "User", target.id);
  }
  revalidatePath("/admin/brugere");
  return {};
}

export type ResetLinkState = { url?: string; error?: string };

export async function createResetLink(_prev: ResetLinkState, formData: FormData): Promise<ResetLinkState> {
  const actor = await requireTeknik("LEAD");
  const target = await loadTarget(actor, formData.get("userId"));
  if (!target) return { error: "Ikke tilladt" };

  const token = generateToken();
  await db.$transaction([
    // Only the newest link works.
    db.passwordResetToken.updateMany({
      where: { userId: target.id, usedAt: null },
      data: { usedAt: new Date() },
    }),
    db.passwordResetToken.create({
      data: { userId: target.id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + RESET_TTL_MS) },
    }),
  ]);
  await audit(actor.id, "user.reset_link", "User", target.id);

  return { url: `${await appUrl()}/nulstil/${token}` };
}

/** ADMIN only: permanently removes the personal data of a deactivated user. */
export async function eraseUser(formData: FormData) {
  const actor = await requireAdmin();
  const target = await loadTarget(actor, formData.get("userId"));
  if (!target) return refresh();
  if (isDemoAccount(target.id)) return;
  if (target.status !== "DISABLED") return;
  await anonymizeUser(target.id);
  await audit(actor.id, "user.erase", "User", target.id);
  revalidatePath("/admin/brugere");
}
