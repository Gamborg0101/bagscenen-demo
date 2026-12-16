import Link from "next/link";
import { emptySecEvent } from "@/lib/sec-events/form";
import { requireAdministration } from "@/lib/session";
import { SecEventForm } from "../event-form";

export const metadata = { title: "Nyt arrangement · Bagscenen" };

export default async function NewSecEventPage() {
  await requireAdministration();
  return (
    <div className="space-y-6">
      <Link href="/administration/arrangementer" className="inline-block py-1 text-xs text-muted hover:text-fg">
        ← Arrangementer
      </Link>
      <h1 className="text-xl font-semibold tracking-tight">Nyt arrangement</h1>
      <SecEventForm eventId={null} initial={emptySecEvent} />
    </div>
  );
}
