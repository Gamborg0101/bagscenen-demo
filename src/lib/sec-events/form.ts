// The secretaries' event form: its shape, validation and conversion to/from the database.
// Pure module (no server imports) so the client form and tests can use it.
import { z } from "zod";
import type { SecretaryEvent } from "@prisma/client";
import { addDays, toDateInput, toTimeInput, zonedTimeAfter, zonedToUtc } from "@/lib/datetime";
import { RETENTION } from "@/lib/retention-periods";
import { DRINKS, FOODS } from "./labels";

export const KINDS = ["PHD_FORSVAR", "RECEPTION", "FORELAESNING", "KONFERENCE", "SEMINAR", "FEST", "ANDET"] as const;
export const FUNDINGS = ["INSTITUT", "AFDELING", "FORSKNINGSPROGRAM", "EKSTERN", "ANDET"] as const;
export const DRINKS_BY = ["ARRANGOER", "SEKRETARIAT"] as const;
export const AUDIENCES = ["ALLE", "INVITEREDE"] as const;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Højst ${max} tegn`)
    .transform((v) => v || null);
const optionalTime = z
  .string()
  .trim()
  .refine((v) => v === "" || TIME.test(v), "Skriv et tidspunkt som tt:mm")
  .transform((v) => v || null);
const count = (max: number) => z.number().int("Skriv et helt tal").min(0, "Kan ikke være negativt").max(max, `Højst ${max}`).nullable();
/** A choice that must be made: null (nothing picked) gets `message`. */
const required = <T extends readonly [string, ...string[]]>(values: T, message: string) =>
  z
    .enum(values)
    .nullable()
    .transform((v, ctx) => {
      if (v === null) {
        ctx.addIssue({ code: "custom", message });
        return z.NEVER;
      }
      return v;
    });
const keys = <T extends readonly [string, ...string[]]>(values: T) =>
  z
    .array(z.enum(values))
    .max(values.length)
    .transform((v) => values.filter((k) => v.includes(k)));

/** "2027-02-30" passes the pattern but isn't a day: it must survive a round trip through a Date. */
function realDate(v: string): boolean {
  const [y, m, d] = v.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

/** How far inside the retention period the earliest allowed date lies. */
const EARLIEST_DATE_MARGIN_DAYS = 7;

/** Today in Copenhagen plus `days`, as "YYYY-MM-DD". */
const isoDateFromToday = (days: number) => addDays(toDateInput(new Date()), days);

/**
 * A-tier fields are always shown; B tier ("Mere") holds the less common ones; C tier is the free-text comment.
 * Only title, kind, date and start time are needed to save; the rest can be filled in as it becomes known.
 */
export const secEventFormSchema = z.object({
  // A tier
  title: z.string().trim().min(1, "Skriv en titel").max(200, "Højst 200 tegn"),
  kind: required(KINDS, "Vælg en type"),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Vælg en dato")
    .refine(realDate, "Datoen findes ikke")
    .refine(
      // A week inside the retention period, so an event isn't anonymised the night after it is entered.
      (v) => v >= isoDateFromToday(-(RETENTION.eventPersonalDataDays - EARLIEST_DATE_MARGIN_DAYS)) && v <= isoDateFromToday(2 * 366),
      "Datoen skal ligge højst et år tilbage og højst to år frem",
    ),
  startTime: z.string().trim().regex(TIME, "Skriv et starttidspunkt som tt:mm"),
  endTime: optionalTime,
  location: text(200),
  organiserName: text(120),
  organiserEmail: z
    .string()
    .trim()
    .max(254, "Højst 254 tegn")
    .refine((v) => v === "" || z.email().safeParse(v).success, "Ugyldig e-mail")
    .transform((v) => v.toLowerCase() || null),
  organiserPhone: z
    .string()
    .trim()
    .max(40, "Højst 40 tegn")
    .refine((v) => /^[+\d\s()-]*$/.test(v), "Skriv kun tal i telefonnummeret")
    .transform((v) => v || null),
  guests: count(5000),
  coffee: z.boolean(),
  coffeeAt: optionalTime,
  funding: z.enum(FUNDINGS).nullable(),
  fundingNote: text(200),
  approved: z.boolean(),
  helperSetupAt: optionalTime,
  helperCleanup: z.boolean(),
  // B tier ("Mere")
  food: keys(FOODS),
  drinks: keys(DRINKS),
  drinksBy: z.enum(DRINKS_BY).nullable(),
  budgetKr: count(10_000_000),
  signs: text(1000),
  posters: count(200),
  doorsOpenUntil: optionalTime,
  audience: z.enum(AUDIENCES).nullable(),
  // C tier
  comment: text(2000),
});

export type SecEventFormInput = z.input<typeof secEventFormSchema>;
export type SecEventFormData = z.output<typeof secEventFormSchema>;

/** The fields in the "Mere" block: it opens by itself when any of them is filled in. */
export const MORE_FIELDS = ["food", "drinks", "drinksBy", "budgetKr", "signs", "posters", "doorsOpenUntil", "audience"] as const;

export function hasMore(f: Pick<SecEventFormInput, (typeof MORE_FIELDS)[number]>): boolean {
  return f.food.length > 0 || f.drinks.length > 0 || f.drinksBy !== null || f.budgetKr !== null || f.signs.trim() !== "" || f.posters !== null || f.doorsOpenUntil.trim() !== "" || f.audience !== null;
}

export const emptySecEvent: SecEventFormInput = {
  title: "",
  kind: null,
  date: "",
  startTime: "",
  endTime: "",
  location: "",
  organiserName: "",
  organiserEmail: "",
  organiserPhone: "",
  guests: null,
  coffee: false,
  coffeeAt: "",
  funding: null,
  fundingNote: "",
  approved: false,
  helperSetupAt: "",
  helperCleanup: false,
  food: [],
  drinks: [],
  drinksBy: null,
  budgetKr: null,
  signs: "",
  posters: null,
  doorsOpenUntil: "",
  audience: null,
  comment: "",
};

/** The validated form as database columns. A time for the coffee only with coffee; who buys drinks only with drinks. */
export function secEventData(f: SecEventFormData) {
  const startsAt = zonedToUtc(f.date, f.startTime);
  const { date: _d, startTime: _s, endTime, ...rest } = f; // eslint-disable-line @typescript-eslint/no-unused-vars
  return {
    ...rest,
    startsAt,
    endsAt: endTime ? zonedTimeAfter(f.date, endTime, startsAt) : null,
    coffeeAt: f.coffee ? f.coffeeAt : null,
    fundingNote: f.funding ? f.fundingNote : null,
    drinksBy: f.drinks.length > 0 ? f.drinksBy : null,
  };
}

/** A saved event back into the form. */
export function secEventToForm(e: SecretaryEvent): SecEventFormInput {
  return {
    title: e.title,
    kind: e.kind,
    date: toDateInput(e.startsAt),
    startTime: toTimeInput(e.startsAt),
    endTime: e.endsAt ? toTimeInput(e.endsAt) : "",
    location: e.location ?? "",
    organiserName: e.organiserName ?? "",
    organiserEmail: e.organiserEmail ?? "",
    organiserPhone: e.organiserPhone ?? "",
    guests: e.guests,
    coffee: e.coffee,
    coffeeAt: e.coffeeAt ?? "",
    funding: e.funding,
    fundingNote: e.fundingNote ?? "",
    approved: e.approved,
    helperSetupAt: e.helperSetupAt ?? "",
    helperCleanup: e.helperCleanup,
    food: FOODS.filter((k) => e.food.includes(k)),
    drinks: DRINKS.filter((k) => e.drinks.includes(k)),
    drinksBy: e.drinksBy,
    budgetKr: e.budgetKr,
    signs: e.signs ?? "",
    posters: e.posters,
    doorsOpenUntil: e.doorsOpenUntil ?? "",
    audience: e.audience,
    comment: e.comment ?? "",
  };
}
