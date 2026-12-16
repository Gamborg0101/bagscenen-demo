import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { LastChanged } from "@/components/sec-event-details";
import { db } from "@/lib/db";
import { secEventToForm } from "@/lib/sec-events/form";
import { requireAdministration } from "@/lib/session";
import { SecEventForm } from "../../event-form";

export const metadata = { title: "Redigér arrangement · Bagscenen" };

export default async function EditSecEventPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdministration();
  const { id } = await params;
  if (!z.cuid().safeParse(id).success) notFound();
  const person = { select: { firstName: true, lastName: true, anonymizedAt: true } } as const;
  const event = await db.secretaryEvent.findUnique({ where: { id }, include: { createdBy: person, updatedBy: person } });
  // Once retention has cleared the organiser's details, the event is a record only.
  if (!event || event.anonymizedAt) notFound();
  return (
    <div className="space-y-6">
      <Link href={`/administration/arrangementer/${id}`} className="inline-block py-1 text-xs text-muted hover:text-fg">
        ← Arrangementet
      </Link>
      <div className="space-y-1">
        <LastChanged event={event} />
        <h1 className="text-xl font-semibold tracking-tight">Redigér arrangement</h1>
      </div>
      <SecEventForm eventId={id} initial={secEventToForm(event)} version={event.updatedAt.toISOString()} />
    </div>
  );
}
