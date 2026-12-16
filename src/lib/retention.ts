import "server-only";
import type { Prisma, SecretaryEventKind } from "@prisma/client";
import { db } from "@/lib/db";
import { RETENTION } from "@/lib/retention-periods";
import { KIND_LABEL } from "@/lib/sec-events/labels";
import { anonymizeUser } from "@/lib/users";

export { RETENTION };

/** Event columns that hold free text from the organiser's booking form (see intakeToForm). */
const EVENT_FREE_TEXT = ["generalNotes", "stageNotes", "micPurpose", "techRiderNotes", "lightingNotes", "otherFurniture"] as const;

const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000);

/** Deletes or anonymises personal data that is past its retention period. Idempotent. */
export async function runRetention() {
  const r = RETENTION;

  const pendingSignups = await db.user.deleteMany({
    where: { status: "PENDING", createdAt: { lt: daysAgo(r.pendingSignupDays) } },
  });

  const staleUsers = await db.user.findMany({
    where: { status: "DISABLED", anonymizedAt: null, disabledAt: { lt: daysAgo(r.disabledUserDays) } },
    select: { id: true },
  });
  for (const u of staleUsers) await anonymizeUser(u.id);

  // Events are kept for reference, but the personal data around them is not.
  const oldEvents = { OR: [{ endsAt: { lt: daysAgo(r.eventPersonalDataDays) } }, { endsAt: null, startsAt: { lt: daysAgo(r.eventPersonalDataDays) } }] };
  const contacts = await db.eventContact.deleteMany({ where: { event: oldEvents } });
  const notes = await db.eventNote.deleteMany({ where: { event: oldEvents } });
  const techRiders = await db.techRider.deleteMany({ where: { plan: { event: oldEvents } } });
  const reasons = await db.invitation.updateMany({ where: { event: oldEvents, partialReason: { not: null } }, data: { partialReason: null } });
  // The organiser's free text (programme, "Andet", band details, …) is copied into these columns by
  // intakeToForm and may name people; the event's structured requirements stay.
  const hasText = (col: (typeof EVENT_FREE_TEXT)[number]): Prisma.EventWhereInput => ({ AND: [{ [col]: { not: null } }, { [col]: { not: "" } }] });
  const eventTexts = await db.event.updateMany({
    where: { AND: [oldEvents, { OR: EVENT_FREE_TEXT.map(hasText) }] },
    data: Object.fromEntries(EVENT_FREE_TEXT.map((col) => [col, null])) as Prisma.EventUpdateManyMutationInput,
  });

  const requests = await db.eventRequest.deleteMany({
    where: {
      OR: [
        { status: "OPEN", expiresAt: { lt: daysAgo(r.openRequestGraceDays) } },
        // CONVERTED: the form data went at conversion, but the label (who the link was sent to) stays until
        // now. Nothing references a request (the event keeps its own copy), so the row goes.
        { status: { in: ["SUBMITTED", "ARCHIVED", "CONVERTED"] }, createdAt: { lt: daysAgo(r.requestDays) } },
      ],
    },
  });

  // Computer orders keep their lines and totals; the new employee's details, the approver's name, the
  // comment and the notes go.
  const anonymousOrder = { employeeName: null, employeeId: null, employeeEmail: null, department: null, startDate: null, comments: null, macApprovedBy: null, anonymizedAt: new Date() };
  const dueOrders = { anonymizedAt: null, closedAt: { lt: daysAgo(r.orderPersonalDataDays) } };
  const closedOrders = await db.computerOrder.updateMany({ where: dueOrders, data: anonymousOrder });
  // After the orders, so a note added meanwhile goes too (no notes can be added once anonymised).
  const orderNotes = await db.computerOrderNote.deleteMany({ where: { order: { anonymizedAt: { not: null } } } });
  const staleDrafts = await db.computerOrder.deleteMany({ where: { status: "DRAFT", updatedAt: { lt: daysAgo(r.staleOrderDays) } } });
  // Still open well after the employee started: close it, so the rule above clears it later.
  const staleOrders = await db.computerOrder.updateMany({
    where: { status: { in: ["SUBMITTED", "ORDERED"] }, startDate: { lt: daysAgo(r.staleOrderDays) } },
    data: { status: "CLOSED", closedAt: new Date() },
  });

  // Secretaries' events are kept for reference; the organiser's details, the signs' text, the comment and the
  // account note go, and the title (which may name the person, "Ph.d.-forsvar: <navn>") becomes the kind's label.
  let secEventCount = 0;
  for (const kind of Object.keys(KIND_LABEL) as SecretaryEventKind[]) {
    const { count } = await db.secretaryEvent.updateMany({
      where: { anonymizedAt: null, kind, ...oldEvents },
      data: { title: KIND_LABEL[kind], organiserName: null, organiserEmail: null, organiserPhone: null, signs: null, comment: null, fundingNote: null, anonymizedAt: new Date() },
    });
    secEventCount += count;
  }

  const audit = await db.auditLog.deleteMany({ where: { createdAt: { lt: daysAgo(r.auditLogDays) } } });
  const errors = await db.errorEvent.deleteMany({ where: { createdAt: { lt: daysAgo(r.errorDays) } } });
  const resetTokens = await db.passwordResetToken.deleteMany({
    where: { OR: [{ usedAt: { lt: daysAgo(r.tokenDays) } }, { expiresAt: { lt: daysAgo(r.tokenDays) } }] },
  });
  const helperKeys = await db.shopHelperToken.deleteMany({
    where: {
      OR: [
        { revokedAt: { lt: daysAgo(r.helperKeyDays) } },
        { lastUsedAt: { lt: daysAgo(r.helperKeyDays) } },
        { lastUsedAt: null, createdAt: { lt: daysAgo(r.helperKeyDays) } },
      ],
    },
  });
  const attempts = await db.authAttempt.deleteMany({ where: { createdAt: { lt: daysAgo(1) } } });

  return {
    pendingSignups: pendingSignups.count,
    anonymisedUsers: staleUsers.length,
    eventContacts: contacts.count,
    eventNotes: notes.count,
    techRiders: techRiders.count,
    partialReasons: reasons.count,
    eventTexts: eventTexts.count,
    requests: requests.count,
    orders: closedOrders.count,
    orderNotes: orderNotes.count,
    ordersClosed: staleOrders.count,
    secretaryEvents: secEventCount,
    orderDrafts: staleDrafts.count,
    auditLog: audit.count,
    errors: errors.count,
    resetTokens: resetTokens.count,
    helperKeys: helperKeys.count,
    authAttempts: attempts.count,
  };
}
