"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { secEventData, secEventFormSchema, secEventToForm, type SecEventFormInput } from "@/lib/sec-events/form";
import { conflictMessage } from "@/lib/sec-events/labels";
import { mergeSecEvent } from "@/lib/sec-events/merge";
import { canLinkTeknikEvent } from "@/lib/sec-events/teknik-view";
import { requireAdministration } from "@/lib/session";

export type SaveSecEventResult = {
  id?: string;
  error?: string;
  issues?: { path: string; message: string }[];
  /** Someone else saved meanwhile and changed these fields too: the form shows the saved values (`current`). */
  conflicts?: (keyof SecEventFormInput)[];
  /** Saved, and these fields kept someone else's change made meanwhile (keys only). */
  theirs?: (keyof SecEventFormInput)[];
  current?: SecEventFormInput;
  version?: string;
};

const NOT_FOUND = "Arrangementet findes ikke, eller det kan ikke længere rettes.";

/** What the edit form was loaded with: the values and the row's `updatedAt`. Only compared, never saved. */
const baseSchema = z
  .object({ version: z.iso.datetime(), values: z.record(z.string().max(40), z.json()) })
  .nullable();

type Tx = Prisma.TransactionClient;
/** Serialises saves (and link changes) of one event, so the merge reads what the other save wrote. */
const lockRow = (tx: Tx, id: string) => tx.$queryRaw`SELECT id FROM "SecretaryEvent" WHERE id = ${id} FOR UPDATE`;

/**
 * Creates or updates a secretary's event. Every secretary may change every event (shared, like orders). Two
 * people may edit at once: fields only one of them changed are merged; a field both changed is a conflict, and
 * then nothing is saved and the form gets the saved values back.
 */
export async function saveSecEvent(eventId: string | null, input: unknown, base: unknown = null): Promise<SaveSecEventResult> {
  const user = await requireAdministration();
  if (eventId !== null && !z.cuid().safeParse(eventId).success) return { error: NOT_FOUND };
  const parsedBase = baseSchema.safeParse(base);
  if (!parsedBase.success) return { error: "Formularen er for gammel. Genindlæs siden, og prøv igen." };

  const parsed = secEventFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      error: "Nogle felter skal rettes.",
      issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    };
  }

  if (eventId === null) {
    const { id } = await db.secretaryEvent.create({ data: { ...secEventData(parsed.data), createdById: user.id, updatedById: user.id }, select: { id: true } });
    await audit(user.id, "secEvent.create", "SecretaryEvent", id);
    revalidatePath("/administration/arrangementer");
    return { id };
  }
  if (!parsedBase.data) return { error: "Formularen er for gammel. Genindlæs siden, og prøv igen." };
  const { values: original } = parsedBase.data;
  const mine = input as SecEventFormInput; // validated above

  const outcome = await db.$transaction(async (tx): Promise<SaveSecEventResult> => {
    await lockRow(tx, eventId);
    // Once retention has cleared the organiser's details, the event is a record only.
    const row = await tx.secretaryEvent.findFirst({ where: { id: eventId, anonymizedAt: null } });
    if (!row) return { error: NOT_FOUND };
    const current = secEventToForm(row);
    const { merged, conflicts, theirs } = mergeSecEvent(original as SecEventFormInput, mine, current);
    if (conflicts.length > 0) return { error: conflictMessage(conflicts), conflicts, current, version: row.updatedAt.toISOString() };

    const final = secEventFormSchema.safeParse(merged);
    if (!final.success) return { error: "Arrangementet er ændret af en anden imens, så det ikke kan gemmes sådan. Genindlæs siden." };
    await tx.secretaryEvent.update({ where: { id: eventId }, data: { ...secEventData(final.data), updatedById: user.id } });
    return { id: eventId, theirs };
  });
  if (!outcome.id) return outcome;

  await audit(user.id, "secEvent.update", "SecretaryEvent", eventId);
  revalidatePath("/administration/arrangementer");
  revalidatePath(`/administration/arrangementer/${eventId}`);
  return outcome;
}

export type LinkResult = { error?: string; done?: boolean };

const linkSchema = z.object({ secEventId: z.cuid(), eventId: z.cuid() });

/** Links the teknik event of the same occasion. Refused if either side has been linked by someone else meanwhile. */
export async function linkTeknikEvent(_prev: LinkResult, formData: FormData): Promise<LinkResult> {
  const user = await requireAdministration();
  const parsed = linkSchema.safeParse({ secEventId: formData.get("secEventId"), eventId: formData.get("eventId") });
  if (!parsed.success) return { error: "Vælg et teknik-arrangement." };
  const { secEventId, eventId } = parsed.data;

  const error = await db.$transaction(async (tx) => {
    await lockRow(tx, secEventId);
    const row = await tx.secretaryEvent.findFirst({ where: { id: secEventId, anonymizedAt: null }, select: { startsAt: true, eventId: true } });
    if (!row) return NOT_FOUND;
    if (row.eventId) return "Arrangementet er allerede koblet til et teknik-arrangement af en anden. Genindlæs siden.";
    // Only one of the candidates the page offers (published, not over, near the date, not linked elsewhere).
    if (!(await canLinkTeknikEvent(tx, row.startsAt, eventId)))
      return "Teknik-arrangementet kan ikke kobles (det er ikke offentliggjort, er aflyst eller overstået, ligger for langt fra datoen eller er allerede koblet).";
    try {
      await tx.secretaryEvent.update({ where: { id: secEventId }, data: { eventId, updatedById: user.id } });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return "Teknik-arrangementet er lige blevet koblet til et andet arrangement.";
      throw e;
    }
    return null;
  });
  if (error) return { error };
  await audit(user.id, "secEvent.link", "SecretaryEvent", secEventId);
  revalidatePath(`/administration/arrangementer/${secEventId}`);
  return { done: true };
}

/** Removes the link — only the one the page showed, so a link someone else just changed isn't removed blindly. */
export async function unlinkTeknikEvent(_prev: LinkResult, formData: FormData): Promise<LinkResult> {
  const user = await requireAdministration();
  const parsed = linkSchema.safeParse({ secEventId: formData.get("secEventId"), eventId: formData.get("eventId") });
  if (!parsed.success) return { error: NOT_FOUND };
  const { secEventId, eventId } = parsed.data;
  const { count } = await db.secretaryEvent.updateMany({ where: { id: secEventId, eventId, anonymizedAt: null }, data: { eventId: null, updatedById: user.id } });
  if (count === 0) return { error: "Koblingen er ændret af en anden imens. Genindlæs siden." };
  await audit(user.id, "secEvent.unlink", "SecretaryEvent", secEventId);
  revalidatePath(`/administration/arrangementer/${secEventId}`);
  return { done: true };
}
