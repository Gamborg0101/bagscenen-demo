// The questions a secretary answers about a new employee's desk, and how incomplete or stale
// answers are cleaned up. Pure: the order form uses it live, the server again on save.
import { z } from "zod";
import { addDays, toDateInput } from "@/lib/datetime";
import { ORG } from "@/lib/org";
import { RETENTION } from "@/lib/retention-periods";

export const COMPUTERS = ["PC_LAPTOP", "PC_DESKTOP", "MACBOOK"] as const;
export const PC_MODELS = ["PC_STD14", "PC_STD16", "PC_PERF14", "PC_PERF16"] as const;
export const MAC_MODELS = ["MAC_NEO13", "MAC_AIR13", "MAC_PRO14", "MAC_PRO14_PRO"] as const;
/** Macs that drive only one external screen (MacBook Neo, A18 Pro). */
export const SINGLE_SCREEN_MACS: readonly MacModel[] = ["MAC_NEO13"];
export const NEO_SCREENS_ISSUE = "MacBook Neo kan kun bruge én ekstern skærm. Vælg en anden MacBook, eller én skærm";
export const MONITOR_SIZES = ["24", "27", "34"] as const;
export const KBM_CHOICES = ["NONE", "STANDARD", "MOUSE"] as const;
export const LAYOUTS = ["DA", "EN"] as const;

export type Computer = (typeof COMPUTERS)[number];
export type PcModel = (typeof PC_MODELS)[number];
export type MacModel = (typeof MAC_MODELS)[number];
export type MonitorSize = (typeof MONITOR_SIZES)[number];
export type Kbm = (typeof KBM_CHOICES)[number];
export type Layout = (typeof LAYOUTS)[number];

const count = z.union([z.literal(0), z.literal(1), z.literal(2)]);

/** The answers as the form sends them: unanswered is null, and questions that no longer apply may still hold an old answer. */
export const answersInputSchema = z.object({
  deskHasComputer: z.boolean().nullable(),
  deskComputer: z.enum(COMPUTERS).nullable(),
  requestedComputer: z.enum(COMPUTERS).nullable(),
  macApproved: z.boolean().nullable(),
  macApproverId: z.cuid().nullable(), // which department head approved (DepartmentHead.id; the name is copied to the order on save)
  pcModel: z.enum(PC_MODELS).nullable(),
  macModel: z.enum(MAC_MODELS).nullable(),
  deskMonitors: count.nullable(),
  deskDock: z.boolean().nullable(),
  deskKbm: z.boolean().nullable(),
  monitorsWanted: count.nullable(),
  monitorSize: z.enum(MONITOR_SIZES).nullable(),
  kbm: z.enum(KBM_CHOICES).nullable(),
  layout: z.enum(LAYOUTS).nullable(),
  powerStrip: z.boolean().nullable(),
});

export type AnswersInput = z.infer<typeof answersInputSchema>;

export const emptyAnswers: AnswersInput = {
  deskHasComputer: null,
  deskComputer: null,
  requestedComputer: null,
  macApproved: null,
  macApproverId: null,
  pcModel: null,
  macModel: null,
  deskMonitors: null,
  deskDock: null,
  deskKbm: null,
  monitorsWanted: null,
  monitorSize: null,
  kbm: null,
  layout: null,
  powerStrip: null,
};

/** Complete answers: only the questions that apply are set; the rest are null. */
export type Answers = {
  deskComputer: Computer | null; // null = no computer at the desk
  requestedComputer: Computer | null; // null when there is one at the desk
  macApproved: true | null; // only for a requested MacBook; an unapproved one can't be ordered
  macApproverId: string | null; // with an approved MacBook
  pcModel: PcModel | null;
  macModel: MacModel | null;
  deskMonitors: 0 | 1 | 2;
  deskDock: boolean;
  deskKbm: boolean;
  monitorsWanted: 0 | 1 | 2;
  monitorSize: MonitorSize | null; // only when new monitors are needed
  kbm: Kbm; // NONE when keyboard and mouse are at the desk
  layout: Layout | null; // only for a standard keyboard
  powerStrip: boolean | null; // only for an empty desk (no computer, no monitors)
};

/** Which follow-up questions apply to the answers so far. The form shows exactly these, and `completeAnswers` requires them. */
export function applicableQuestions(a: AnswersInput) {
  const newComputer = a.deskHasComputer === false;
  const mac = newComputer && a.requestedComputer === "MACBOOK";
  const kbm = a.deskKbm === false;
  return {
    deskComputer: a.deskHasComputer === true,
    requestedComputer: newComputer,
    macApproved: mac,
    macApprover: mac && a.macApproved === true,
    pcModel: newComputer && a.requestedComputer === "PC_LAPTOP",
    macModel: mac && a.macApproved === true,
    monitorSize: a.monitorsWanted !== null && a.deskMonitors !== null && a.monitorsWanted > a.deskMonitors,
    kbm,
    layout: kbm && a.kbm === "STANDARD",
    powerStrip: newComputer && a.deskMonitors === 0,
  };
}

/**
 * Keeps only the answers that apply, fills in the defaults (27" monitors, Danish keyboard) and lists
 * the questions still unanswered. A leftover answer (e.g. 34" before the monitors changed) never
 * reaches the shopping list.
 */
export function completeAnswers(a: AnswersInput): { answers: Answers; missing: [] } | { answers: null; missing: string[] } {
  const missing: string[] = [];
  const need = <T,>(value: T | null, question: string): T | null => {
    if (value === null) missing.push(question);
    return value;
  };
  const applies = applicableQuestions(a);

  need(a.deskHasComputer, "Er der en computer ved skrivebordet?");
  const deskComputer = applies.deskComputer ? need(a.deskComputer, "Hvilken computer står ved skrivebordet?") : null;
  const requestedComputer = applies.requestedComputer ? need(a.requestedComputer, "Hvilken computer skal medarbejderen have?") : null;
  const macApproved = applies.macApproved ? need(a.macApproved, "Har afdelingslederen godkendt en MacBook?") : null;
  // A MacBook needs the approval; without it the secretary picks a Windows laptop instead.
  if (macApproved === false) missing.push("Vælg Windows-bærbar, eller få godkendelsen først");
  const macApproverId = applies.macApprover ? need(a.macApproverId, "Hvilken afdelingsleder har godkendt?") : null;
  const pcModel = applies.pcModel ? need(a.pcModel, "Hvilken Windows-bærbar?") : null;
  const macModel = applies.macModel ? need(a.macModel, "Hvilken MacBook?") : null;
  const deskMonitors = need(a.deskMonitors, "Hvor mange skærme står der ved skrivebordet?");
  const deskDock = need(a.deskDock, "Er der en dockingstation ved skrivebordet?");
  const deskKbm = need(a.deskKbm, "Er der tastatur og mus ved skrivebordet?");
  const monitorsWanted = need(a.monitorsWanted, "Hvor mange skærme skal der være i alt?");
  const kbm = applies.kbm ? need(a.kbm, "Skal der bestilles tastatur og mus?") : "NONE";
  const powerStrip = applies.powerStrip ? need(a.powerStrip, "Skal der bruges en forlængerledning?") : null;
  if (macModel && SINGLE_SCREEN_MACS.includes(macModel) && (monitorsWanted ?? 0) >= 2) missing.push(NEO_SCREENS_ISSUE);

  if (missing.length > 0) return { answers: null, missing };
  return {
    answers: {
      deskComputer,
      requestedComputer,
      macApproved: macApproved ? true : null,
      macApproverId,
      pcModel,
      macModel,
      deskMonitors: deskMonitors!,
      deskDock: deskDock!,
      deskKbm: deskKbm!,
      monitorsWanted: monitorsWanted!,
      monitorSize: applies.monitorSize ? (a.monitorSize ?? "27") : null,
      kbm: kbm!,
      layout: applies.layout ? (a.layout ?? "DA") : null,
      powerStrip,
    },
    missing: [],
  };
}

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Højst ${max} tegn`)
    .transform((v) => v || null);

/** Today in Copenhagen (not UTC, which is still yesterday just after midnight) plus `days`, as "YYYY-MM-DD". */
const isoDateFromToday = (days: number) => addDays(toDateInput(new Date()), days);
/** Empty means "not filled in yet": a draft may be saved before everything is known. */
const optional = <T extends z.ZodType<unknown, string>>(schema: T) =>
  z
    .string()
    .trim()
    .transform((v) => v || null)
    .pipe(schema.nullable());

/**
 * The order form: who the equipment is for, the answers and a comment. Only the name is needed to save a
 * draft; the rest is checked when given, and required before the order can be marked ready (missingForReady).
 */
export const orderFormSchema = z.object({
  employeeName: z.string().trim().min(1, "Skriv medarbejderens navn").max(120, "Højst 120 tegn"),
  employeeId: optional(
    z
      .string()
      .regex(ORG.employeeIdPattern, `Skriv et gyldigt ${ORG.employeeIdLabel}, fx ${ORG.employeeIdExample}`)
      .transform((v) => v.toLowerCase()),
  ),
  employeeEmail: optional(z.string().max(254, "Højst 254 tegn").pipe(z.email("Ugyldig e-mail")).transform((v) => v.toLowerCase())),
  department: optional(z.string().max(200, "Højst 200 tegn")),
  // A real date, and not far off: an open order is closed a while after the start date (retention).
  startDate: optional(
    z.iso
      .date("Datoen findes ikke")
      .refine(
        (v) => v >= isoDateFromToday(-RETENTION.staleOrderDays) && v <= isoDateFromToday(2 * 366),
        `Startdatoen skal ligge højst ${RETENTION.staleOrderDays} dage tilbage og højst to år frem`,
      ),
  ),
  comments: optionalText(2000),
  answers: answersInputSchema,
});

/** What still stops a saved draft from being marked "Klar til bestilling". Empty = ready. */
export function missingForReady(order: {
  employeeId: string | null;
  department: string | null;
  startDate: Date | string | null;
  derived: unknown;
}): string[] {
  return [
    !order.employeeId && ORG.employeeIdLabel,
    !order.department && "Institut / afdeling",
    !order.startDate && "Startdato",
    order.derived === null && "Svar på alle spørgsmålene om computer og skrivebord",
  ].filter((x): x is string => Boolean(x));
}

export type OrderFormInput = z.input<typeof orderFormSchema>;
