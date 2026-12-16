import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requirementSections, type RequirementSection } from "@/lib/events/requirements";
import { formatEventRef } from "@/lib/events/ref";

// The one place where the two areas read each other's data, for an event both work on (SecretaryEvent.eventId):
// - a secretary (after requireAdministration) reads a summary of the teknik event her event is linked to, or the
//   short list of teknik events she may link to — never helpers, shifts, phone numbers or contacts;
// - a coordinator (after requireTeknik("LEAD")) reads the secretary event linked to his event.
// Nothing here is a general read path into the other area: every query starts from the link.

type Db = Prisma.TransactionClient | typeof db;

/** Teknik events near the secretary event's date that may be linked: ± this many days. */
export const LINK_WINDOW_DAYS = 14;

/**
 * Published teknik events that aren't over (as the helpers see them: no drafts, nothing cancelled or past), near
 * the date and not linked elsewhere. A link made earlier stays shown even if its event later ends or turns draft.
 */
const candidateWhere = (startsAt: Date, now: Date): Prisma.EventWhereInput => ({
  status: "PUBLISHED",
  startsAt: { gte: new Date(startsAt.getTime() - LINK_WINDOW_DAYS * 86_400_000), lte: new Date(startsAt.getTime() + LINK_WINDOW_DAYS * 86_400_000) },
  OR: [{ endsAt: { gte: now } }, { endsAt: null, startsAt: { gte: now } }],
  secretaryEvent: null,
});

/** For the "Kobl til teknik-arrangement" select: id, ref, title and date only. */
export async function teknikCandidates(startsAt: Date): Promise<{ id: string; ref: string; title: string; startsAt: Date; location: string | null }[]> {
  const events = await db.event.findMany({
    where: candidateWhere(startsAt, new Date()),
    orderBy: { startsAt: "asc" },
    take: 50,
    select: { id: true, refYear: true, refNumber: true, title: true, startsAt: true, location: true },
  });
  return events.map((e) => ({ id: e.id, ref: formatEventRef(e), title: e.title, startsAt: e.startsAt, location: e.location }));
}

/** The server's check of a link: the event must be one of the candidates. */
export async function canLinkTeknikEvent(tx: Db, startsAt: Date, eventId: string): Promise<boolean> {
  return (await tx.event.count({ where: { id: eventId, ...candidateWhere(startsAt, new Date()) } })) > 0;
}

export type TeknikSummary = {
  id: string;
  ref: string;
  title: string;
  startsAt: Date;
  endsAt: Date | null;
  location: string | null;
  status: "DRAFT" | "PUBLISHED" | "CANCELLED";
  expectedAttendees: number | null;
  requirements: RequirementSection[];
  generalNotes: string | null;
  /** The coordinators' notes on the event (not the helpers'). */
  notes: { id: string; author: string; createdAt: Date; body: string }[];
};

/** The teknik event a secretary event is linked to, as secretaries may see it; null when not linked. */
export async function linkedTeknikEvent(secEventId: string): Promise<TeknikSummary | null> {
  const link = await db.secretaryEvent.findUnique({
    where: { id: secEventId },
    select: {
      event: {
        include: {
          notes: {
            where: { author: { role: { in: ["LEAD", "ADMIN"] } } },
            orderBy: { createdAt: "asc" },
            select: { id: true, body: true, createdAt: true, author: { select: { firstName: true, lastName: true, anonymizedAt: true } } },
          },
        },
      },
    },
  });
  const e = link?.event;
  if (!e) return null;
  return {
    id: e.id,
    ref: formatEventRef(e),
    title: e.title,
    startsAt: e.startsAt,
    endsAt: e.endsAt,
    location: e.location,
    status: e.status,
    expectedAttendees: e.expectedAttendees,
    requirements: requirementSections(e),
    generalNotes: e.generalNotes,
    notes: e.notes.map((n) => ({
      id: n.id,
      author: n.author && !n.author.anonymizedAt ? `${n.author.firstName} ${n.author.lastName}` : "Tidligere koordinator",
      createdAt: n.createdAt,
      body: n.body,
    })),
  };
}

/** For coordinators (LEAD/ADMIN only: it holds the organiser's details): the secretary event linked to a teknik event. */
export function linkedSecretaryEvent(eventId: string) {
  return db.secretaryEvent.findUnique({
    where: { eventId },
    include: {
      createdBy: { select: { firstName: true, lastName: true, anonymizedAt: true } },
      updatedBy: { select: { firstName: true, lastName: true, anonymizedAt: true } },
    },
  });
}
