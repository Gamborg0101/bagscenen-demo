import type { SecretaryEvent } from "@prisma/client";
import { formatDay, formatRange, formatShortDay, formatTime } from "@/lib/datetime";
import { AUDIENCE_LABEL, DRINK_LABEL, DRINKS_BY_LABEL, FOOD_LABEL, FUNDING_LABEL, listText } from "@/lib/sec-events/labels";
import { LATE_CATERING_TEXT, lateCatering } from "@/lib/sec-events/warnings";

type Person = { firstName: string; lastName: string; anonymizedAt: Date | null } | null;

const time = (hhmm: string) => hhmm.replace(":", ".");

/** "Sidst ændret af <fornavn> tirs. 15. dec. kl. 22.40" — the first name is enough between colleagues. */
export function LastChanged({ event }: { event: { updatedAt: Date; updatedBy: Person; createdBy: Person } }) {
  const by = event.updatedBy ?? event.createdBy;
  return (
    <p className="text-xs text-muted">
      Sidst ændret af {by && !by.anonymizedAt ? by.firstName : "tidligere bruger"} {formatShortDay(event.updatedAt)} kl. {formatTime(event.updatedAt)}
    </p>
  );
}

/**
 * Everything filled in on a secretary event, read-only: on its own page and in the coordinators' "Sekretariat"
 * section. `headingLevel`: 2 under the page's h1, 3 inside a section with its own h2 — no level is skipped.
 */
export function SecEventDetails({ e, now = new Date(), warn = true, headingLevel = 2 }: { e: SecretaryEvent; now?: Date; warn?: boolean; headingLevel?: 2 | 3 }) {
  const H = headingLevel === 2 ? "h2" : "h3";
  const organiser = [e.organiserName, e.organiserEmail, e.organiserPhone].filter(Boolean);
  const helper = [e.helperSetupAt && `opsætning kl. ${time(e.helperSetupAt)}`, e.helperCleanup && "oprydning"].filter(Boolean).join(" og ");
  const rows: [string, React.ReactNode][] = [
    ["Tid", <span key="t" className="inline-block first-letter:uppercase">{`${formatDay(e.startsAt)}, ${formatRange(e.startsAt, e.endsAt)}`}</span>],
    ["Sted", e.location],
    ["Gæster", e.guests !== null && String(e.guests)],
    ["Arrangør", organiser.length > 0 && organiser.join(" · ")],
    ["Kaffe og te", e.coffee && (e.coffeeAt ? `Ja, klar kl. ${time(e.coffeeAt)}` : "Ja")],
    ["Mad", listText(FOOD_LABEL, e.food)],
    ["Drikkevarer", e.drinks.length > 0 && [listText(DRINK_LABEL, e.drinks), e.drinksBy && `${DRINKS_BY_LABEL[e.drinksBy].toLowerCase()} køber`].filter(Boolean).join(" – ")],
    ["Betales af", e.funding && [FUNDING_LABEL[e.funding], e.fundingNote].filter(Boolean).join(" · ")],
    ["Godkendt", (e.funding || e.approved) && (e.approved ? "Ja" : "Nej, ikke endnu")],
    ["Budget", e.budgetKr !== null && `${e.budgetKr.toLocaleString("da-DK")} kr.`],
    ["Studentermedhjælper", helper && helper.charAt(0).toUpperCase() + helper.slice(1)],
    ["Plakater (A3)", e.posters !== null && String(e.posters)],
    ["Døre åbne til", e.doorsOpenUntil && `kl. ${time(e.doorsOpenUntil)}`],
    ["Hvem kan komme", e.audience && AUDIENCE_LABEL[e.audience]],
  ];

  return (
    <div className="space-y-6">
      {warn && lateCatering(e, now) && (
        <p role="status" className="border-l-2 border-warn pl-2 text-sm text-warn">
          {LATE_CATERING_TEXT}.
        </p>
      )}

      <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
        {rows
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted">{label}</dt>
              <dd className="mb-1 sm:mb-0">{value}</dd>
            </div>
          ))}
      </dl>

      {e.signs && (
        <section className="space-y-1 text-sm break-inside-avoid">
          <H className="text-xs font-medium tracking-wide text-muted uppercase">Tekst til skilte</H>
          <p className="whitespace-pre-line">{e.signs}</p>
        </section>
      )}

      {e.comment && (
        <section className="space-y-1 text-sm break-inside-avoid">
          <H className="text-xs font-medium tracking-wide text-muted uppercase">Kommentar</H>
          <p className="whitespace-pre-line">{e.comment}</p>
        </section>
      )}

      {e.anonymizedAt && <p className="text-xs text-muted">Arrangørens oplysninger, skilte og kommentar er slettet efter reglerne for opbevaring.</p>}
    </div>
  );
}
