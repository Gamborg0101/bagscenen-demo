"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { SecretaryEventKind } from "@prisma/client";
import { DateInput, TimeInput } from "@/components/date-time-inputs";
import { Block, FieldError } from "@/components/form-block";
import { Label, NumberInput, Segmented, TextArea, TextInput, Toggle } from "@/components/form-controls";
import { buttonClass } from "@/components/styles";
import { zonedToUtc } from "@/lib/datetime";
import { switchKind, withStartTime } from "@/lib/sec-events/defaults";
import { hasMore, MORE_FIELDS, type SecEventFormInput } from "@/lib/sec-events/form";
import { mergeSecEvent } from "@/lib/sec-events/merge";
import { AUDIENCE_LABEL, DRINK_LABEL, DRINKS, DRINKS_BY_LABEL, FOOD_LABEL, FOODS, formatFieldValue, FUNDING_LABEL, KIND_LABEL } from "@/lib/sec-events/labels";
import { LATE_CATERING_TEXT, lateCatering } from "@/lib/sec-events/warnings";
import { saveSecEvent, type SaveSecEventResult } from "./actions";

const options = <T extends string>(labels: Record<T, string>) => (Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value] }));

/** In page order, so the first field with an error gets focus. */
const FIELDS = [
  "kind",
  "title",
  "date",
  "startTime",
  "endTime",
  "location",
  "guests",
  "organiserName",
  "organiserEmail",
  "organiserPhone",
  "coffee",
  "coffeeAt",
  "funding",
  "fundingNote",
  "approved",
  "helperSetupAt",
  "helperCleanup",
  "food",
  "drinks",
  "drinksBy",
  "budgetKr",
  "posters",
  "doorsOpenUntil",
  "signs",
  "audience",
  "comment",
] as const satisfies readonly (keyof SecEventFormInput)[];
type FieldName = (typeof FIELDS)[number];

/** A refused field: Zod's message, or a field someone else changed meanwhile (`conflict`). */
type Issue = { path: string; message: string; conflict?: boolean };

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Toggles a pick, keeping the list in the fixed order (so the same picks always compare equal). */
const flip = <T extends string>(all: readonly T[], list: readonly T[], value: T): T[] => all.filter((k) => (k === value ? !list.includes(k) : list.includes(k)));

/** `version`: the saved event's updatedAt, with `initial` the base a save is merged against (edits only). */
export function SecEventForm({ eventId, initial, version = null }: { eventId: string | null; initial: SecEventFormInput; version?: string | null }) {
  const router = useRouter();
  const [f, setF] = useState(initial);
  // What the form was loaded with (or last got back from the server): someone else's changes since are merged.
  const [base, setBase] = useState({ values: initial, version });
  const [moreOpen, setMoreOpen] = useState(() => hasMore(initial));
  const [result, setResult] = useState<{ error?: string; issues?: Issue[] }>({});
  // The saved values at the last conflict, shown next to the conflicting fields.
  const [saved, setSaved] = useState<SecEventFormInput | null>(null);
  // Counts submits, so the alert is announced again even when its text is the same.
  const [submits, setSubmits] = useState(0);
  const [pending, startTransition] = useTransition();
  const isNew = eventId === null;

  const issueFor = (key: string) => result.issues?.find((i) => i.path === key || i.path.startsWith(`${key}.`));
  /** A corrected field drops its old error at once, instead of at the next save. */
  const clearIssue = (key: string) => setResult((r) => (r.issues?.some((i) => i.path === key || i.path.startsWith(`${key}.`)) ? { ...r, issues: r.issues.filter((i) => i.path !== key && !i.path.startsWith(`${key}.`)) } : r));
  const set = <K extends keyof SecEventFormInput>(key: K, value: SecEventFormInput[K]) => {
    setF((prev) => ({ ...prev, [key]: value }));
    clearIssue(key);
  };
  // Templates only fill in a new event; on a saved one the kind is just a label.
  const pickKind = (kind: SecretaryEventKind) => {
    const next = isNew ? switchKind(f, kind) : { ...f, kind };
    setF(next);
    if (hasMore(next)) setMoreOpen(true);
    clearIssue("kind");
  };
  const setStart = (v: string) => {
    setF((prev) => (isNew ? withStartTime(prev, v) : { ...prev, startTime: v }));
    clearIssue("startTime");
  };

  const late =
    DATE.test(f.date) && lateCatering({ startsAt: zonedToUtc(f.date, TIME.test(f.startTime) ? f.startTime : "23:59"), coffee: f.coffee, food: f.food, drinks: f.drinks, drinksBy: f.drinksBy }, new Date());

  /**
   * A refused field: its message (with the saved value and "Brug den gemte" after a conflict), and the props that
   * mark it invalid and tie it to the message and to its hint (`hintId`).
   */
  const fieldError = (name: FieldName, hintId?: string) => {
    const issue = issueFor(name);
    const describedBy = [hintId, issue && `${name}-error`].filter(Boolean).join(" ") || undefined;
    const props = { "aria-invalid": issue ? true : undefined, "aria-describedby": describedBy };
    if (!issue) return { props, invalid: false, describedBy, message: null };
    const savedValue = issue.conflict && saved ? formatFieldValue(name, saved[name]) : undefined;
    const message = (
      <FieldError id={`${name}-error`}>
        {issue.conflict && saved ? (
          <>
            Ændret af en anden imens. {savedValue === null ? "Gemt nu: tomt." : `Gemt nu: «${savedValue}».`}{" "}
            <button type="button" className="inline-block py-0.5 font-medium underline underline-offset-2" onClick={() => set(name, saved[name])}>
              Brug den gemte
            </button>
          </>
        ) : (
          issue.message
        )}
      </FieldError>
    );
    return { props, invalid: true, describedBy, message };
  };

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmits((n) => n + 1);
    startTransition(async () => {
      let res: SaveSecEventResult;
      try {
        res = await saveSecEvent(eventId, f, base.version ? base : null);
      } catch {
        res = { error: "Der skete en fejl. Prøv igen — det, du har skrevet, er ikke tabt." };
      }
      if (res.id) {
        // Someone else's changes were kept too: the event page says which fields (keys, never values).
        const query = res.theirs?.length ? `?flettet=${res.theirs.join(",")}` : "";
        return router.push(`/administration/arrangementer/${res.id}${query}`);
      }
      let issues: Issue[] = res.issues ?? [];
      if (res.current && res.version) {
        // Saved meanwhile by someone else: take their changes where I changed nothing, but keep my own value where
        // we both changed a field (with theirs shown next to it). Their save becomes the base, so saving again
        // applies my value on purpose.
        const { merged, conflicts } = mergeSecEvent(base.values, f, res.current);
        const next: Record<string, unknown> = { ...merged };
        for (const key of conflicts) next[key] = f[key];
        setF(next as SecEventFormInput);
        setBase({ values: res.current, version: res.version });
        setSaved(res.current);
        if (hasMore(next as SecEventFormInput)) setMoreOpen(true);
        issues = (res.conflicts ?? []).map((path) => ({ path, message: "Ændret af en anden imens.", conflict: true }));
      }
      setResult({ error: res.error, issues });
      const firstBad = FIELDS.find((name) => issues.some((i) => i.path === name || i.path.startsWith(`${name}.`)));
      if (firstBad && (MORE_FIELDS as readonly string[]).includes(firstBad)) setMoreOpen(true);
      if (firstBad)
        setTimeout(() => {
          // A choice group takes focus on its tab stop, a list of picks on its first button.
          const el = document.getElementById(firstBad);
          const target = el?.matches("input, textarea, select, button") ? el : el?.querySelector<HTMLElement>("[role=radio][tabindex='0'], button, input");
          (target ?? el)?.focus();
        });
      else window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  const kindHint = isNew ? "kind-hint" : undefined;
  return (
    <form onSubmit={submit} className="space-y-8" noValidate>
      {result.error && (
        <div key={submits} role="alert" className="rounded-md border border-danger/40 p-3 text-danger">
          <p className="font-medium">{result.error}</p>
        </div>
      )}
      <p className="text-sm text-muted">Kun type, titel, dato og start skal være udfyldt. Resten kan komme senere.</p>

      <Block title="Arrangementet">
        <Choice
          id="kind"
          label="Hvilken slags arrangement?"
          hint={isNew ? "Vælg typen først – så udfyldes det, den slags plejer at kræve. Du kan rette alt bagefter." : undefined}
          options={options(KIND_LABEL)}
          value={f.kind}
          onChange={pickKind}
          required
          error={fieldError("kind", kindHint)}
        />
        <div>
          <Label htmlFor="title">Titel</Label>
          <TextInput
            id="title"
            value={f.title}
            onChange={(v) => set("title", v)}
            maxLength={200}
            placeholder="Fx Ph.d.-forsvar: Lyd i byrummet"
            aria-required
            {...fieldError("title", "title-hint").props}
          />
          <p id="title-hint" className="mt-1 text-xs text-muted">
            Skriv emnet – ikke personens navn.
          </p>
          {fieldError("title").message}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="col-span-2">
            <Label htmlFor="date">Dato</Label>
            <DateInput id="date" value={f.date} onChange={(v) => set("date", v)} aria-required {...fieldError("date").props} />
            {fieldError("date").message}
          </div>
          <div>
            <Label htmlFor="startTime">Start</Label>
            <TimeInput id="startTime" value={f.startTime} onChange={setStart} aria-required {...fieldError("startTime").props} />
            {fieldError("startTime").message}
          </div>
          <div>
            <Label htmlFor="endTime">Slut (valgfri)</Label>
            <TimeInput id="endTime" value={f.endTime} onChange={(v) => set("endTime", v)} {...fieldError("endTime").props} />
            {fieldError("endTime").message}
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-[1fr_10rem]">
          <div>
            <Label htmlFor="location">Sted</Label>
            <TextInput id="location" value={f.location} onChange={(v) => set("location", v)} maxLength={200} placeholder="Bygning og lokale" {...fieldError("location").props} />
            {fieldError("location").message}
          </div>
          <div>
            <Label htmlFor="guests">Antal gæster</Label>
            <NumberInput id="guests" value={f.guests} onChange={(v) => set("guests", v)} max={5000} {...fieldError("guests").props} />
            {fieldError("guests").message}
          </div>
        </div>
      </Block>

      <Block title="Arrangør" intro="Den, du har talt med om arrangementet.">
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <Label htmlFor="organiserName">Navn</Label>
            <TextInput id="organiserName" value={f.organiserName} onChange={(v) => set("organiserName", v)} maxLength={120} autoComplete="off" {...fieldError("organiserName").props} />
            {fieldError("organiserName").message}
          </div>
          <div>
            <Label htmlFor="organiserEmail">E-mail</Label>
            <TextInput id="organiserEmail" type="email" value={f.organiserEmail} onChange={(v) => set("organiserEmail", v)} maxLength={254} autoComplete="off" {...fieldError("organiserEmail").props} />
            {fieldError("organiserEmail").message}
          </div>
          <div>
            <Label htmlFor="organiserPhone">Telefon</Label>
            <TextInput id="organiserPhone" type="tel" value={f.organiserPhone} onChange={(v) => set("organiserPhone", v)} maxLength={40} autoComplete="off" {...fieldError("organiserPhone").props} />
            {fieldError("organiserPhone").message}
          </div>
        </div>
      </Block>

      <Block title="Forplejning og økonomi">
        {late && (
          <p role="status" className="border-l-2 border-warn pl-2 text-sm text-warn">
            {LATE_CATERING_TEXT}.
          </p>
        )}
        <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
          <div>
            <Toggle id="coffee" label="Kaffe og te" checked={f.coffee} onChange={(v) => set("coffee", v)} invalid={fieldError("coffee").invalid} describedBy={fieldError("coffee").describedBy} />
            {fieldError("coffee").message}
          </div>
          {f.coffee && (
            <div className="w-28">
              <Label htmlFor="coffeeAt">Klar kl.</Label>
              <TimeInput id="coffeeAt" value={f.coffeeAt} onChange={(v) => set("coffeeAt", v)} {...fieldError("coffeeAt").props} />
              {fieldError("coffeeAt").message}
            </div>
          )}
        </div>
        <Choice id="funding" label="Hvem betaler?" options={options(FUNDING_LABEL)} value={f.funding} onChange={(v) => set("funding", v)} error={fieldError("funding")} />
        {f.funding && (
          <div>
            <Label htmlFor="fundingNote">Konto eller bevilling (valgfri)</Label>
            <TextInput id="fundingNote" value={f.fundingNote} onChange={(v) => set("fundingNote", v)} maxLength={200} {...fieldError("fundingNote").props} />
            {fieldError("fundingNote").message}
          </div>
        )}
        <div>
          <Toggle id="approved" label="Udgiften er godkendt" checked={f.approved} onChange={(v) => set("approved", v)} invalid={fieldError("approved").invalid} describedBy={fieldError("approved").describedBy} />
          {fieldError("approved").message}
        </div>
      </Block>

      <Block title="Studentermedhjælper">
        <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-4">
          <div>
            <Label htmlFor="helperSetupAt">Opsætning kl.</Label>
            <TimeInput id="helperSetupAt" value={f.helperSetupAt} onChange={(v) => set("helperSetupAt", v)} {...fieldError("helperSetupAt", "helperSetupAt-hint").props} />
            {fieldError("helperSetupAt").message}
          </div>
          <div className="col-span-2 sm:col-span-3">
            <Toggle
              id="helperCleanup"
              label="Hjælp til oprydning"
              checked={f.helperCleanup}
              onChange={(v) => set("helperCleanup", v)}
              invalid={fieldError("helperCleanup").invalid}
              describedBy={fieldError("helperCleanup").describedBy}
            />
            {fieldError("helperCleanup").message}
          </div>
        </div>
        <p id="helperSetupAt-hint" className="-mt-2 text-xs text-muted">
          Lad tidspunktet stå tomt, hvis der ikke skal hjælp til opsætning.
        </p>
      </Block>

      <details open={moreOpen} onToggle={(e) => setMoreOpen(e.currentTarget.open)} className="rounded-lg border border-line">
        <summary className="cursor-pointer px-3 py-2 text-sm">
          Mere <span className="text-muted">– mad, drikkevarer, budget, skilte, plakater</span>
        </summary>
        <div className="space-y-6 px-3 pt-2 pb-4">
          <Picks id="food" label="Mad" labels={FOOD_LABEL} value={f.food} onToggle={(v) => set("food", flip(FOODS, f.food, v))} error={fieldError("food")} />
          <Picks id="drinks" label="Drikkevarer" labels={DRINK_LABEL} value={f.drinks} onToggle={(v) => set("drinks", flip(DRINKS, f.drinks, v))} error={fieldError("drinks")} />
          {f.drinks.length > 0 && (
            <Choice id="drinksBy" label="Hvem køber drikkevarerne?" options={options(DRINKS_BY_LABEL)} value={f.drinksBy} onChange={(v) => set("drinksBy", v)} error={fieldError("drinksBy")} />
          )}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div>
              <Label htmlFor="budgetKr">Budget (kr.)</Label>
              <NumberInput id="budgetKr" value={f.budgetKr} onChange={(v) => set("budgetKr", v)} {...fieldError("budgetKr").props} />
              {fieldError("budgetKr").message}
            </div>
            <div>
              <Label htmlFor="posters">Plakater (A3)</Label>
              <NumberInput id="posters" value={f.posters} onChange={(v) => set("posters", v)} max={200} {...fieldError("posters").props} />
              {fieldError("posters").message}
            </div>
            <div>
              <Label htmlFor="doorsOpenUntil">Døre åbne til kl.</Label>
              <TimeInput id="doorsOpenUntil" value={f.doorsOpenUntil} onChange={(v) => set("doorsOpenUntil", v)} {...fieldError("doorsOpenUntil").props} />
              {fieldError("doorsOpenUntil").message}
            </div>
          </div>
          <div>
            <Label htmlFor="signs">Tekst til skilte</Label>
            <TextArea id="signs" value={f.signs} onChange={(v) => set("signs", v)} rows={2} maxLength={1000} placeholder="Fx Ph.d.-forsvar → lokale 2.14" {...fieldError("signs").props} />
            {fieldError("signs").message}
          </div>
          <Choice id="audience" label="Hvem kan komme?" options={options(AUDIENCE_LABEL)} value={f.audience} onChange={(v) => set("audience", v)} error={fieldError("audience")} />
        </div>
      </details>

      <Block title="Kommentar">
        <div>
          <Label htmlFor="comment">Andet (valgfri)</Label>
          <TextArea id="comment" value={f.comment} onChange={(v) => set("comment", v)} rows={3} maxLength={2000} {...fieldError("comment", "comment-hint").props} />
          <p id="comment-hint" className="mt-1 text-xs text-muted">
            Det sjældne: blomster, gave, navneskilte, særlig kost, garderobe …
          </p>
          {fieldError("comment").message}
        </div>
      </Block>

      <div className="space-y-2">
        {/* The banner at the top is off-screen on a phone: the summary is repeated here (announced only up there). */}
        {result.error && !pending && <p className="text-sm text-danger">{result.error}</p>}
        <button type="submit" className={buttonClass("primary")} disabled={pending}>
          {pending ? "Gemmer…" : "Gem arrangement"}
        </button>
      </div>
    </form>
  );
}

type FieldErrorView = { invalid: boolean; describedBy?: string; message: React.ReactNode };

/** One choice out of a few, named by its visible label (also for screen readers). */
function Choice<T extends string>({
  id,
  label,
  hint,
  options: all,
  value,
  onChange,
  required,
  error,
}: {
  id: string;
  label: string;
  hint?: string;
  options: readonly { value: T; label: string }[];
  value: T | null;
  onChange: (v: T) => void;
  required?: boolean;
  /** From `fieldError(id, hint && \`${id}-hint\`)`: marks the group and ties it to its message and hint. */
  error: FieldErrorView;
}) {
  return (
    <div className="space-y-1.5">
      <p id={`${id}-label`} className="text-sm">
        {label}
      </p>
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-muted">
          {hint}
        </p>
      )}
      {/* The id lets a refused save move focus to the group's tab stop. */}
      <div id={id}>
        <Segmented labelledBy={`${id}-label`} options={all} value={value} onChange={onChange} required={required} invalid={error.invalid} describedBy={error.describedBy} />
      </div>
      {error.message}
    </div>
  );
}

/** Several picks out of a list (food, drinks): buttons that stay pressed. */
function Picks<K extends string>({
  id,
  label,
  labels,
  value,
  onToggle,
  error,
}: {
  id: string;
  label: string;
  labels: Record<K, string>;
  value: readonly string[];
  onToggle: (v: K) => void;
  error: FieldErrorView;
}) {
  const labelId = useId();
  return (
    <div className="space-y-1.5">
      <p id={labelId} className="text-sm">
        {label}
      </p>
      <div
        id={id}
        role="group"
        aria-labelledby={labelId}
        aria-describedby={error.describedBy}
        className={`flex flex-wrap gap-1.5 ${error.invalid ? "rounded-md outline outline-offset-2 outline-danger" : ""}`}
      >
        {(Object.keys(labels) as K[]).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={value.includes(k)}
            onClick={() => onToggle(k)}
            className={`rounded-md border px-2.5 py-1.5 text-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg ${
              value.includes(k) ? "border-fg bg-fg text-bg" : "border-line text-muted hover:text-fg"
            }`}
          >
            {labels[k]}
          </button>
        ))}
      </div>
      {error.message}
    </div>
  );
}
