"use server";

import { revalidatePath } from "next/cache";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { inTeknik } from "@/lib/areas";
import { audit } from "@/lib/audit";
import { zonedTimeAfter, zonedToUtc } from "@/lib/datetime";
import { db } from "@/lib/db";
import { canViewEvent } from "@/lib/events/access";
import { lockEventStaffing, newlyOverbooked } from "@/lib/events/capacity";
import { shiftName } from "@/lib/events/format";
import { carryHolds, needsApproval } from "@/lib/events/holds";
import { isEventLocked, noteSchema, responseSchema } from "@/lib/events/response";
import { heldInvitations } from "@/lib/events/view";
import { hasRole, requireTeknik } from "@/lib/session";

export type ActionResult = { ok?: boolean; error?: string };

function revalidateEvent(eventId: string) {
  revalidatePath(`/arrangementer/${eventId}`);
  revalidatePath(`/admin/arrangementer/${eventId}`);
  revalidatePath("/");
}

const ALREADY_ON = "Du er allerede på. Kontakt koordinatoren, hvis noget skal ændres.";

type InvitationWithEvent = Prisma.InvitationGetPayload<{ include: { event: { include: { shifts: true } } } }>;

/**
 * Writes an answer (shifts / own time windows, or a decline) to an invitation.
 * Whole shifts are free to take; a helper's own time window is an application with a reason that
 * waits for the coordinator's OK, and other helpers can't take the places it holds meanwhile.
 * The coordinator's changes need no OK.
 */
async function applyAnswer(invitation: InvitationWithEvent, input: unknown, actorId: string, action: string, byHelper: boolean): Promise<ActionResult> {
  const parsed = responseSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Ugyldigt svar" };
  const { status, shifts: picks, windows, reason } = parsed.data;
  const event = invitation.event;
  if (isEventLocked(event)) return { error: "Arrangementet er afsluttet." };
  if (status === "ACCEPTED" && event.status === "CANCELLED") return { error: "Arrangementet er aflyst." };

  const shiftRows = [];
  for (const pick of picks) {
    const s = event.shifts.find((x) => x.id === pick.id);
    if (!s) return { error: "En af vagterne findes ikke længere. Genindlæs siden." };
    if (s.durationMinutes == null) {
      shiftRows.push({ shiftId: s.id, startsAt: s.startsAt, endsAt: s.endsAt });
    } else {
      // Duration shift: the helper chooses when to start; it lasts the given duration.
      if (!pick.date || !pick.start) return { error: "Vælg hvornår vagten starter." };
      const startsAt = zonedToUtc(pick.date, pick.start);
      shiftRows.push({ shiftId: s.id, startsAt, endsAt: new Date(startsAt.getTime() + s.durationMinutes * 60_000) });
    }
  }

  const rows =
    status === "DECLINED"
      ? []
      : [
          ...shiftRows,
          ...windows.map((w) => {
            const startsAt = zonedToUtc(w.date, w.start);
            return { shiftId: null, startsAt, endsAt: w.end ? zonedTimeAfter(w.date, w.end, startsAt) : null };
          }),
        ];

  const applying = needsApproval(event.shifts, rows);
  if (byHelper && applying && !reason) return { error: "Skriv kort, hvorfor du ikke kan tage hele vagter." };

  const result = await db.$transaction(async (tx) => {
    // Re-read under the lock: someone else may have taken the last place since the page loaded.
    await lockEventStaffing(tx, event.id);
    // The answer itself may have changed too (another tab said yes, or the coordinator removed it).
    const current = await tx.invitation.findUnique({ where: { id: invitation.id }, select: { status: true, partialReason: true } });
    if (!current) return { error: "Svaret findes ikke længere. Genindlæs siden." };
    if (byHelper && current.status === "ACCEPTED") return { error: ALREADY_ON };
    const shifts = await tx.shift.findMany({ where: { eventId: event.id } });
    const invitations = await tx.invitation.findMany({ where: { eventId: event.id }, include: { availabilities: true } });
    const mine = rows.map((r, i) => ({ ...r, id: `new-${i}`, invitationId: invitation.id }));
    const after = invitations.map((i) => (i.id === invitation.id ? { ...i, status, availabilities: mine, partialApproval: null } : i));
    const before = byHelper ? heldInvitations(shifts, invitations) : invitations;
    const overbooked = newlyOverbooked({ shifts, invitations: before }, { shifts, invitations: byHelper ? carryHolds(before, after) : after });
    if (overbooked) return { full: overbooked };

    await tx.availability.deleteMany({ where: { invitationId: invitation.id } });
    await tx.availability.createMany({ data: rows.map((r) => ({ ...r, invitationId: invitation.id })) });
    await tx.invitation.update({
      where: { id: invitation.id },
      data: {
        status,
        respondedAt: new Date(),
        partialApproval: byHelper && applying ? "PENDING" : null,
        // A coordinator's change keeps the helper's reason while own windows remain.
        partialReason: !applying ? null : byHelper ? reason : current.partialReason,
      },
    });
    return null;
  });
  if (result && "error" in result) {
    revalidateEvent(event.id);
    return { error: result.error };
  }
  if (result) {
    const { full } = result;
    revalidateEvent(event.id);
    return { error: `${shiftName(full)} har allerede ${full.helpersNeeded} på i det tidsrum. Genindlæs siden for at se, hvor der mangler folk.` };
  }
  await audit(actorId, action, "Invitation", invitation.id);
  revalidateEvent(event.id);
  return { ok: true };
}

/**
 * A helper takes shifts on an event, or says they can't come ("Kan ikke deltage"). Every helper may
 * answer any published event that isn't over; the answer row is created on the first answer.
 * Once they have said yes, only the coordinator can change or cancel their shifts
 * (so nothing changes without the coordinator knowing).
 */
export async function respondToEvent(eventId: string, input: unknown): Promise<ActionResult> {
  const user = await requireTeknik();
  z.cuid().parse(eventId);
  const event = await db.event.findUnique({ where: { id: eventId }, select: { status: true, startsAt: true, endsAt: true } });
  if (!event || event.status === "DRAFT") return { error: "Arrangementet findes ikke." };

  let invitation = await db.invitation.findUnique({
    where: { eventId_userId: { eventId, userId: user.id } },
    include: { event: { include: { shifts: true } } },
  });
  if (invitation?.status === "ACCEPTED") return { error: ALREADY_ON };
  if (!invitation) {
    if (event.status !== "PUBLISHED" || isEventLocked(event)) return { error: "Arrangementet tager ikke imod svar." };
    invitation = await db.invitation.upsert({
      where: { eventId_userId: { eventId, userId: user.id } },
      create: { eventId, userId: user.id },
      update: {},
      include: { event: { include: { shifts: true } } },
    });
  }
  const status = responseSchema.safeParse(input).data?.status;
  return applyAnswer(invitation, input, user.id, status === "DECLINED" ? "invitation.decline" : "invitation.accept", true);
}

/** Coordinator changes a helper's shifts or cancels them ("Ret vagter" / "Meld fra"). */
export async function setHelperAnswer(invitationId: string, input: unknown): Promise<ActionResult> {
  const actor = await requireTeknik("LEAD");
  z.cuid().parse(invitationId);
  const invitation = await db.invitation.findUnique({
    where: { id: invitationId },
    include: { event: { include: { shifts: true } }, user: { select: { role: true } } },
  });
  if (!invitation) return { error: "Medhjælperen er ikke længere på arrangementet." };
  if (!inTeknik(invitation.user.role)) return { error: "Brugeren er flyttet til administration og kan ikke tage vagter." };
  const status = responseSchema.safeParse(input).data?.status;
  return applyAnswer(invitation, input, actor.id, status === "DECLINED" ? "invitation.coordinator_decline" : "invitation.coordinator_update", false);
}

export async function addNote(eventId: string, body: string): Promise<ActionResult> {
  const user = await requireTeknik();
  z.cuid().parse(eventId);
  const parsed = noteSchema.safeParse(body);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const event = await db.event.findUnique({ where: { id: eventId }, select: { status: true, startsAt: true, endsAt: true } });
  if (!event || !(await canViewEvent(user, { id: eventId, ...event }))) return { error: "Ikke tilladt" };
  if (!hasRole(user.role, "LEAD")) {
    if (isEventLocked(event)) return { error: "Arrangementet er afsluttet." };
    // "Aftaler & noter" is for the people working the event.
    const mine = await db.invitation.findUnique({ where: { eventId_userId: { eventId, userId: user.id } }, select: { status: true } });
    if (mine?.status !== "ACCEPTED") return { error: "Tag en vagt for at skrive noter." };
  }

  await db.eventNote.create({ data: { eventId, authorId: user.id, body: parsed.data } });
  revalidateEvent(eventId);
  return { ok: true };
}

/** Authors can delete their own notes; leads/admins can delete any. */
export async function deleteNote(noteId: string): Promise<ActionResult> {
  const user = await requireTeknik();
  z.cuid().parse(noteId);
  const note = await db.eventNote.findUnique({ where: { id: noteId } });
  if (!note) return { ok: true };
  if (note.authorId !== user.id && !hasRole(user.role, "LEAD")) return { error: "Ikke tilladt" };

  await db.eventNote.delete({ where: { id: noteId } });
  revalidateEvent(note.eventId);
  return { ok: true };
}
