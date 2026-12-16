import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PrintButton } from "@/components/print-button";
import { LastChanged, SecEventDetails } from "@/components/sec-event-details";
import { buttonClass } from "@/components/styles";
import { formatDay, formatRange, formatShortDay, formatStamp, formatTime } from "@/lib/datetime";
import { db } from "@/lib/db";
import { EVENT_STATUS_LABEL } from "@/lib/events/labels";
import { FIELD_LABEL, KIND_LABEL } from "@/lib/sec-events/labels";
import { linkedTeknikEvent, teknikCandidates, type TeknikSummary } from "@/lib/sec-events/teknik-view";
import { requireAdministration } from "@/lib/session";
import { TeknikLinkControls } from "./teknik-link";

export const metadata = { title: "Arrangement · Bagscenen" };

const mergedFieldsParam = z
  .string()
  .max(400)
  .transform((v) => [...new Set(v.split(","))].filter((k): k is keyof typeof FIELD_LABEL => Object.hasOwn(FIELD_LABEL, k)));

const person = { select: { firstName: true, lastName: true, anonymizedAt: true } } as const;

/** One secretary's event, as filled in: what to order and arrange, laid out to print; and the teknik side, if any. */
export default async function SecEventPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ flettet?: string | string[] }> }) {
  await requireAdministration();
  const { id } = await params;
  // After a save that also kept someone else's changes: which fields (keys only, never values).
  const merged = mergedFieldsParam.safeParse((await searchParams).flettet);
  const mergedNames = merged.success ? merged.data.map((k) => FIELD_LABEL[k]) : [];
  if (!z.cuid().safeParse(id).success) notFound();
  const e = await db.secretaryEvent.findUnique({ where: { id }, include: { createdBy: person, updatedBy: person } });
  if (!e) notFound();
  const teknik = await linkedTeknikEvent(id);
  const candidates = !teknik && !e.anonymizedAt ? await teknikCandidates(e.startsAt) : [];

  return (
    <article className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <Link href="/administration/arrangementer" className="mr-auto inline-block py-1 text-xs text-muted hover:text-fg">
          ← Arrangementer
        </Link>
        {!e.anonymizedAt && (
          <Link href={`/administration/arrangementer/${id}/rediger`} className={buttonClass("secondary")}>
            Redigér
          </Link>
        )}
        <PrintButton label="Print" />
      </div>

      {mergedNames.length > 0 && (
        <p role="status" className="rounded-md border border-line p-3 text-sm print:hidden">
          Gemt – også ændringer fra en anden ({mergedNames.join(", ")}).
        </p>
      )}

      <header className="space-y-1">
        <LastChanged event={e} />
        <p className="text-xs text-muted">{KIND_LABEL[e.kind]}</p>
        <h1 className="text-xl font-semibold tracking-tight">{e.title}</h1>
      </header>

      <SecEventDetails e={e} />

      <section className="space-y-3 break-inside-avoid" aria-labelledby="teknik-title">
        <h2 id="teknik-title" className="border-b border-line pb-1 text-xs font-medium tracking-wide text-muted uppercase">
          Teknik
        </h2>
        {teknik && <TeknikDetails t={teknik} />}
        {e.anonymizedAt ? (
          !teknik && <p className="text-sm text-muted">Ikke koblet til et teknik-arrangement.</p>
        ) : (
          <TeknikLinkControls
            secEventId={id}
            linkedId={teknik?.id ?? null}
            candidates={candidates.map((c) => ({
              id: c.id,
              label: `${c.ref} · ${formatShortDay(c.startsAt)} ${formatTime(c.startsAt)} · ${c.title}${c.location ? ` (${c.location})` : ""}`,
            }))}
          />
        )}
      </section>
    </article>
  );
}

/** What teknik has planned, read-only: no helpers, shifts or contacts. */
function TeknikDetails({ t }: { t: TeknikSummary }) {
  return (
    <div className="space-y-4 text-sm">
      <div>
        <p className="text-xs text-muted">
          <span className="tabular-nums">{t.ref}</span> · {EVENT_STATUS_LABEL[t.status]}
          {t.location && ` · ${t.location}`}
        </p>
        <p className={`font-medium ${t.status === "CANCELLED" ? "line-through" : ""}`}>{t.title}</p>
        <p className="inline-block first-letter:uppercase">
          {formatDay(t.startsAt)}, {formatRange(t.startsAt, t.endsAt)}
          {t.expectedAttendees !== null && ` · ${t.expectedAttendees} deltagere`}
        </p>
      </div>
      {t.requirements.length > 0 && (
        <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-[auto_1fr]">
          {t.requirements.map((r) => (
            <div key={r.title} className="contents">
              <dt className="text-muted">{r.title}</dt>
              <dd className="mb-1 sm:mb-0">
                {r.items.join(", ")}
                {r.notes.map((n) => (
                  <span key={n} className="block whitespace-pre-line text-muted">
                    {n}
                  </span>
                ))}
                {r.warnings.map((w) => (
                  <span key={w} className="block text-warn">
                    {w}
                  </span>
                ))}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {t.generalNotes && (
        <div>
          <h3 className="text-xs text-muted">Generelt</h3>
          <p className="whitespace-pre-line">{t.generalNotes}</p>
        </div>
      )}
      {t.notes.length > 0 && (
        <div>
          <h3 className="text-xs text-muted">Koordinatorernes noter</h3>
          <ul className="space-y-1">
            {t.notes.map((n) => (
              <li key={n.id}>
                <span className="text-xs text-muted">
                  {n.author}, {formatStamp(n.createdAt)}:
                </span>{" "}
                <span className="whitespace-pre-line">{n.body}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
