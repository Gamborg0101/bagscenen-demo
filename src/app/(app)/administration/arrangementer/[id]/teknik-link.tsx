"use client";

import { useActionState, useRef, useState } from "react";
import { buttonClass, inputClass } from "@/components/styles";
import { linkTeknikEvent, unlinkTeknikEvent, type LinkResult } from "../actions";

/**
 * Links the teknik event of the same occasion (so technicians and secretaries see each other's plans), or removes
 * the link. Rendered in the same place whether linked or not, so its success message survives the page refreshing.
 */
export function TeknikLinkControls({
  secEventId,
  linkedId,
  candidates,
}: {
  secEventId: string;
  /** The linked teknik event, or null. */
  linkedId: string | null;
  candidates: { id: string; label: string }[];
}) {
  const [linked, link, linking] = useActionState<LinkResult, FormData>(linkTeknikEvent, {});
  const [unlinked, unlink, unlinking] = useActionState<LinkResult, FormData>(unlinkTeknikEvent, {});
  // Tied to the link it was opened on: once the link is gone, so is the question.
  const [asking, setAsking] = useState<string | null>(null);
  const confirming = linkedId !== null && asking === linkedId;
  const opener = useRef<HTMLButtonElement>(null);
  const keep = () => {
    setAsking(null);
    requestAnimationFrame(() => opener.current?.focus());
  };

  const done = linkedId ? linked.done && "Arrangementerne er koblet sammen." : unlinked.done && "Koblingen er fjernet.";
  const notice = done && (
    <p role="status" className="text-sm text-ok">
      {done}
    </p>
  );

  if (linkedId) {
    return (
      <div className="space-y-1 print:hidden">
        {notice}
        {confirming ? (
          <form action={unlink} onKeyDown={(e) => e.key === "Escape" && keep()} className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="secEventId" value={secEventId} />
            <input type="hidden" name="eventId" value={linkedId} />
            <p className="text-sm">Fjern koblingen til teknik-arrangementet? I kan ikke længere se hinandens planer.</p>
            <button className={buttonClass("danger", "sm")} disabled={unlinking}>
              Ja, fjern kobling
            </button>
            <button type="button" autoFocus className={buttonClass("secondary", "sm")} onClick={keep}>
              Fortryd
            </button>
          </form>
        ) : (
          <button ref={opener} type="button" className={buttonClass("secondary", "sm")} onClick={() => setAsking(linkedId)}>
            Fjern kobling
          </button>
        )}
        {unlinked.error && (
          <p role="alert" className="text-sm text-danger">
            {unlinked.error}
          </p>
        )}
      </div>
    );
  }

  if (candidates.length === 0) {
    return (
      <div className="space-y-1">
        {notice}
        <p className="text-sm text-muted">Ikke koblet. Teknik har ingen arrangementer inden for to uger før eller efter datoen, som kan kobles.</p>
      </div>
    );
  }
  return (
    <form action={link} className="space-y-2">
      {notice}
      <input type="hidden" name="secEventId" value={secEventId} />
      <label htmlFor="teknik-event" className="block text-sm">
        Kobl til teknik-arrangement
      </label>
      <p id="teknik-event-hint" className="text-xs text-muted">
        Hvis teknik også er med, kan I se hinandens planer for arrangementet.
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <select id="teknik-event" name="eventId" required defaultValue="" aria-describedby="teknik-event-hint" className={`${inputClass} sm:max-w-md`}>
          <option value="" disabled>
            Vælg arrangement
          </option>
          {candidates.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
        <button className={buttonClass("secondary")} disabled={linking}>
          Kobl sammen
        </button>
      </div>
      {linked.error && (
        <p role="alert" className="text-sm text-danger">
          {linked.error}
        </p>
      )}
    </form>
  );
}
