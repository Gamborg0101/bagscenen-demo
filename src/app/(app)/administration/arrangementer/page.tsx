import Link from "next/link";
import { buttonClass } from "@/components/styles";
import { formatRange, formatShortDay } from "@/lib/datetime";
import { db } from "@/lib/db";
import { KIND_LABEL } from "@/lib/sec-events/labels";
import { LATE_CATERING_TEXT, lateCatering } from "@/lib/sec-events/warnings";
import { requireAdministration } from "@/lib/session";

export const metadata = { title: "Arrangementer · Bagscenen" };

const select = {
  id: true,
  title: true,
  kind: true,
  startsAt: true,
  endsAt: true,
  location: true,
  coffee: true,
  food: true,
  drinks: true,
  drinksBy: true,
  createdBy: { select: { firstName: true, lastName: true, anonymizedAt: true } },
} as const;

/** The secretaries' events, shared by all of them: upcoming first (soonest on top), past ones folded away. */
export default async function SecEventsPage() {
  await requireAdministration();
  const now = new Date();
  // An event is upcoming until it ends (or, without an end, until it starts).
  const upcomingWhere = { OR: [{ endsAt: { gte: now } }, { endsAt: null, startsAt: { gte: now } }] };
  const upcoming = await db.secretaryEvent.findMany({ where: upcomingWhere, orderBy: { startsAt: "asc" }, take: 300, select });
  // Written out, not NOT(upcoming): NOT over a null endsAt matches nothing in SQL, so events without an end would vanish.
  const pastWhere = { OR: [{ endsAt: { lt: now } }, { endsAt: null, startsAt: { lt: now } }] };
  const past = await db.secretaryEvent.findMany({ where: pastWhere, orderBy: { startsAt: "desc" }, take: 100, select });

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight">Arrangementer</h1>
        <div className="flex items-center gap-4">
          <Link href="/administration/bestillinger" className="text-sm text-muted hover:text-fg">
            Computerbestillinger
          </Link>
          <Link href="/administration/arrangementer/ny" className={buttonClass("primary")}>
            Nyt arrangement
          </Link>
        </div>
      </div>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">
          Kommende <span className="font-normal text-muted">({upcoming.length})</span>
        </h2>
        {upcoming.length === 0 ? (
          <p className="text-sm text-muted">Ingen kommende arrangementer. Start med “Nyt arrangement”, når du har talt med en arrangør.</p>
        ) : (
          <EventList events={upcoming} now={now} />
        )}
      </section>

      {past.length > 0 && (
        <details className="rounded-lg border border-line">
          <summary className="cursor-pointer px-3 py-2 text-sm">
            Afholdte <span className="text-muted">({past.length})</span>
          </summary>
          <div className="px-3 pb-3">
            <EventList events={past} now={now} />
          </div>
        </details>
      )}
    </div>
  );
}

type Row = {
  id: string;
  title: string;
  kind: keyof typeof KIND_LABEL;
  startsAt: Date;
  endsAt: Date | null;
  location: string | null;
  coffee: boolean;
  food: string[];
  drinks: string[];
  drinksBy: string | null;
  createdBy: { firstName: string; lastName: string; anonymizedAt: Date | null } | null;
};

function EventList({ events, now }: { events: Row[]; now: Date }) {
  return (
    <ul className="divide-y divide-line border-y border-line">
      {events.map((e) => {
        const by = e.createdBy && !e.createdBy.anonymizedAt ? `${e.createdBy.firstName} ${e.createdBy.lastName}` : "tidligere bruger";
        return (
          <li key={e.id}>
            <Link href={`/administration/arrangementer/${e.id}`} className="block py-3 hover:underline">
              <p className="line-clamp-2 font-medium break-words">{e.title}</p>
              <p className="truncate text-xs text-muted">
                {[`${formatShortDay(e.startsAt)} ${formatRange(e.startsAt, e.endsAt)}`, KIND_LABEL[e.kind], e.location].filter(Boolean).join(" · ")}
              </p>
              {lateCatering(e, now) && <p className="text-xs text-warn">{LATE_CATERING_TEXT}</p>}
              <p className="truncate text-xs text-muted">Oprettet af {by}</p>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
