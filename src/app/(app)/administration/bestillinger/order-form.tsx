"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { DateInput } from "@/components/date-time-inputs";
import { Block, FieldError } from "@/components/form-block";
import { Label, Segmented, TextArea, TextInput } from "@/components/form-controls";
import { OrderLines, OrderNotes } from "@/components/order-lines";
import { buttonClass, inputClass } from "@/components/styles";
import { ORG } from "@/lib/org";
import { applicableQuestions, completeAnswers, NEO_SCREENS_ISSUE, SINGLE_SCREEN_MACS, type AnswersInput, type OrderFormInput } from "@/lib/orders/answers";
import { COMPUTER_LABEL, KBM_LABEL, MAC_MODEL_LABEL, MONITOR_SIZE_LABEL, PC_MODEL_LABEL } from "@/lib/orders/labels";
import { buildShoppingList, formatKr, type CatalogEntry } from "@/lib/orders/shopping-list";
import type { MacModel, MonitorSize, PcModel } from "@/lib/orders/answers";
import { saveOrder, type SaveOrderResult } from "./actions";

const options = <T extends string>(labels: Record<T, string>) => (Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value] }));
const YES_NO = [
  { value: "yes", label: "Ja" },
  { value: "no", label: "Nej" },
] as const;
const COUNTS = [
  { value: "0", label: "0" },
  { value: "1", label: "1" },
  { value: "2", label: "2" },
] as const;
const REQUESTED = [
  { value: "PC_LAPTOP", label: COMPUTER_LABEL.PC_LAPTOP },
  { value: "MACBOOK", label: "MacBook (kræver godkendelse fra afdelingsleder)" },
  { value: "PC_DESKTOP", label: COMPUTER_LABEL.PC_DESKTOP },
] as const;

const LAYOUTS = [
  { value: "DA", label: "Dansk" },
  { value: "EN", label: "Engelsk" },
] as const;

const yesNo = (v: boolean | null) => (v === null ? null : v ? "yes" : "no");
const count = (v: 0 | 1 | 2 | null) => (v === null ? null : (String(v) as "0" | "1" | "2"));

const FIELDS = ["employeeName", "employeeId", "employeeEmail", "department", "startDate", "comments"] as const;
type FieldName = (typeof FIELDS)[number];

export type Recommended = { pc: PcModel | null; mac: MacModel | null; macNote: string | null; monitor: MonitorSize | null };
export type HeadOption = { id: string; label: string };

/** Choices most people never need: shown after "Vis andre modeller" (or when already picked). */
const MORE_PCS: PcModel[] = ["PC_PERF14", "PC_PERF16"];
const MORE_MACS: MacModel[] = ["MAC_PRO14_PRO"];

export function OrderForm({
  orderId,
  initial,
  catalog,
  recommended,
  heads,
}: {
  orderId: string | null;
  initial: OrderFormInput;
  catalog: CatalogEntry[];
  recommended: Recommended;
  heads: HeadOption[];
}) {
  const listRef = useRef<HTMLElement>(null);
  const router = useRouter();
  // An approver removed from the list since the order was saved has to be picked again.
  const [f, setF] = useState(() =>
    initial.answers.macApproverId && !heads.some((h) => h.id === initial.answers.macApproverId)
      ? { ...initial, answers: { ...initial.answers, macApproverId: null } }
      : initial,
  );
  const [result, setResult] = useState<SaveOrderResult>({});
  const [pending, startTransition] = useTransition();

  // The monitor size shows the recommended size until one is picked; the total and the save use what is shown.
  const shown = (form: OrderFormInput): OrderFormInput =>
    form.answers.monitorSize || !recommended.monitor ? form : { ...form, answers: { ...form.answers, monitorSize: recommended.monitor } };
  const a = shown(f).answers;
  const setA = (patch: Partial<AnswersInput>) => setF((prev) => ({ ...prev, answers: { ...prev.answers, ...patch } }));
  const set = <K extends keyof OrderFormInput>(key: K, value: OrderFormInput[K]) => {
    setF((prev) => ({ ...prev, [key]: value }));
    // A corrected field drops its old error at once, instead of at the next save.
    setResult((r) => (r.issues?.some((i) => i.path === key) ? { ...r, issues: r.issues.filter((i) => i.path !== key) } : r));
  };

  // The same function the server runs on save; the server never takes these lines from us.
  const { answers, missing } = completeAnswers(a);
  const list = answers ? buildShoppingList(answers, catalog) : null;
  const unavailable = list?.lines.some((l) => !l.available) ?? false;
  const show = applicableQuestions(a);
  /** Marks a field invalid and points it at its message, when the server refused it. */
  const fieldError = (name: FieldName) => {
    const message = result.issues?.find((i) => i.path === name)?.message;
    return message
      ? { props: { "aria-invalid": true, "aria-describedby": `${name}-error` } as const, message: <FieldError id={`${name}-error`}>{message}</FieldError> }
      : { props: {}, message: null };
  };

  function submit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      let res: SaveOrderResult;
      try {
        res = await saveOrder(orderId, shown(f));
      } catch {
        res = { error: "Der skete en fejl. Prøv igen — dine svar er ikke tabt." };
      }
      if (res.id) return router.push(`/administration/bestillinger/${res.id}`);
      setResult(res);
      const firstBad = FIELDS.find((name) => res.issues?.some((i) => i.path === name));
      if (firstBad) document.getElementById(firstBad)?.focus();
      else window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  return (
    <form onSubmit={submit} className="space-y-8 pb-16 min-[90rem]:pb-0">
      {result.error && (
        <div role="alert" className="rounded-md border border-danger/40 p-3 text-danger">
          <p className="font-medium">{result.error}</p>
          {result.issues?.some((i) => i.path.startsWith("answers")) && (
            <p className="mt-1 text-xs">Et af svarene om computeren eller skrivebordet er ugyldigt. Vælg det igen.</p>
          )}
        </div>
      )}

      <Block title="Den nye medarbejder">
        <p className="-mt-2 text-sm text-muted">Oplysninger om den person, der skal have udstyret – ikke dig selv.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="employeeName">Fulde navn</Label>
            <TextInput id="employeeName" value={f.employeeName} onChange={(v) => set("employeeName", v)} required maxLength={120} autoComplete="off" {...fieldError("employeeName").props} />
            {fieldError("employeeName").message}
          </div>
          <div>
            <Label htmlFor="employeeId">{ORG.employeeIdLabel}</Label>
            <TextInput id="employeeId" value={f.employeeId} onChange={(v) => set("employeeId", v)} placeholder={ORG.employeeIdExample} autoComplete="off" {...fieldError("employeeId").props} />
            {fieldError("employeeId").message}
          </div>
          <div>
            <Label htmlFor="employeeEmail">E-mail (valgfri)</Label>
            <TextInput id="employeeEmail" type="email" value={f.employeeEmail} onChange={(v) => set("employeeEmail", v)} maxLength={254} autoComplete="off" {...fieldError("employeeEmail").props} />
            {fieldError("employeeEmail").message}
          </div>
          <div>
            <Label htmlFor="department">Institut / afdeling</Label>
            <TextInput id="department" value={f.department} onChange={(v) => set("department", v)} maxLength={200} {...fieldError("department").props} />
            {fieldError("department").message}
          </div>
          <div>
            <Label htmlFor="startDate">Startdato</Label>
            <DateInput id="startDate" value={f.startDate} onChange={(v) => set("startDate", v)} {...fieldError("startDate").props} />
            {fieldError("startDate").message}
          </div>
        </div>
      </Block>

      <Block title="Computer">
        <Question label="Er der en computer ved det skrivebord, medarbejderen skal bruge?" options={YES_NO} value={yesNo(a.deskHasComputer)} onChange={(v) => setA({ deskHasComputer: v === "yes" })} />
        {show.deskComputer && (
          <Question label="Hvilken computer står der? Der bestilles ingen ny." options={options(COMPUTER_LABEL)} value={a.deskComputer} onChange={(v) => setA({ deskComputer: v })} />
        )}
        {show.requestedComputer && (
          <Question label="Hvilken computer skal medarbejderen have?" options={REQUESTED} value={a.requestedComputer} onChange={(v) => setA({ requestedComputer: v })} />
        )}
        {show.macApproved && (
          <Question
            label="Har afdelingslederen godkendt en MacBook?"
            warning={
              a.macApproved === false
                ? "Der skal være godkendelse fra en afdelingsleder for at bestille en MacBook. Vælg Windows-bærbar ovenfor, eller få godkendelsen først."
                : undefined
            }
            options={YES_NO}
            value={yesNo(a.macApproved)}
            onChange={(v) => setA({ macApproved: v === "yes" })}
          />
        )}
        {show.macApprover && (
          <div className="space-y-1.5">
            <Label htmlFor="macApproverId">Hvilken afdelingsleder har godkendt?</Label>
            {heads.length === 0 ? (
              <p className="text-sm text-danger">Der er ingen afdelingsledere på listen endnu. Bed en admin om at tilføje dem.</p>
            ) : (
              <select
                id="macApproverId"
                value={a.macApproverId ?? ""}
                onChange={(e) => {
                  setA({ macApproverId: e.currentTarget.value || null });
                  setResult((r) => (r.issues ? { ...r, issues: r.issues.filter((i) => i.path !== "answers.macApproverId") } : r));
                }}
                className={`${inputClass} sm:w-80`}
                {...(result.issues?.some((i) => i.path === "answers.macApproverId") ? { "aria-invalid": true, "aria-describedby": "macApproverId-error" } : {})}
              >
                <option value="">Vælg afdelingsleder</option>
                {heads.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.label}
                  </option>
                ))}
              </select>
            )}
            {result.issues
              ?.filter((i) => i.path === "answers.macApproverId")
              .map((i) => (
                <FieldError key={i.message} id="macApproverId-error">
                  {i.message}
                </FieldError>
              ))}
          </div>
        )}
        {show.pcModel && (
          <Question
            label="Hvilken Windows-bærbar?"
            options={options(PC_MODEL_LABEL)}
            recommended={recommended.pc ?? undefined}
            more={MORE_PCS}
            value={a.pcModel}
            onChange={(v) => setA({ pcModel: v })}
          />
        )}
        {show.macModel && (
          <Question
            label="Hvilken MacBook?"
            hint={[recommended.macNote, catalog.some((c) => c.code === "MAC_NEO13") && "MacBook Neo kan kun bruge én ekstern skærm."].filter(Boolean).join(" ") || undefined}
            options={options(MAC_MODEL_LABEL)}
            recommended={recommended.mac ?? undefined}
            more={MORE_MACS}
            value={a.macModel}
            onChange={(v) => setA({ macModel: v })}
          />
        )}
      </Block>

      <Block title="Ved skrivebordet i dag" intro="Det, der står der allerede. Der bestilles intet her." muted>
        <Question label="Skærme" options={COUNTS} value={count(a.deskMonitors)} onChange={(v) => setA({ deskMonitors: Number(v) as 0 | 1 | 2 })} />
        <Question label="Dockingstation" options={YES_NO} value={yesNo(a.deskDock)} onChange={(v) => setA({ deskDock: v === "yes" })} />
        <Question label="Tastatur og mus" options={YES_NO} value={yesNo(a.deskKbm)} onChange={(v) => setA({ deskKbm: v === "yes" })} />
      </Block>

      <Block title="Ønsker" intro="Det, medarbejderen skal have. Herfra kommer indkøbslisten.">
        <Question
          label="Hvor mange skærme skal der være i alt, også dem der står der i forvejen?"
          options={COUNTS}
          value={count(a.monitorsWanted)}
          onChange={(v) => setA({ monitorsWanted: Number(v) as 0 | 1 | 2 })}
          warning={show.macModel && a.macModel && SINGLE_SCREEN_MACS.includes(a.macModel) && (a.monitorsWanted ?? 0) >= 2 ? `${NEO_SCREENS_ISSUE}.` : undefined}
        />
        {show.monitorSize && (
          <Question
            label="Størrelse på de nye skærme"
            options={options(MONITOR_SIZE_LABEL)}
            recommended={recommended.monitor ?? undefined}
            value={a.monitorSize ?? recommended.monitor}
            onChange={(v) => setA({ monitorSize: v })}
          />
        )}
        {show.kbm && (
          <Question label="Skal der bestilles tastatur og mus?" options={options(KBM_LABEL)} value={a.kbm} onChange={(v) => setA({ kbm: v })} />
        )}
        {show.powerStrip && (
          <Question
            label="Skal der bruges en forlængerledning?"
            hint="Skrivebordet er tomt, så tjek, om der er stik nok til computer og skærme."
            options={YES_NO}
            value={yesNo(a.powerStrip)}
            onChange={(v) => setA({ powerStrip: v === "yes" })}
          />
        )}
        {show.layout && (
          <Question label="Tastaturets sprog" options={LAYOUTS} value={a.layout ?? "DA"} onChange={(v) => setA({ layout: v })} />
        )}
        <div>
          <Label htmlFor="comments">Kommentarer (valgfri)</Label>
          <TextArea id="comments" value={f.comments} onChange={(v) => set("comments", v)} rows={3} maxLength={2000} {...fieldError("comments").props} />
            {fieldError("comments").message}
        </div>
      </Block>

      <RunningTotal listRef={listRef} totalOre={list?.totalOre ?? null} lineCount={list?.lines.length ?? 0} missing={missing.length} />

      <section ref={listRef} id="indkoebsliste" aria-labelledby="list-title" aria-live="polite" className="scroll-mt-4 space-y-3 rounded-lg border border-line p-3">
        <h2 id="list-title" className="font-semibold">
          Indkøbsliste til {ORG.itShop}
        </h2>
        {list ? (
          <>
            <OrderLines lines={list.lines} totalOre={list.totalOre} />
            <OrderNotes notes={list.notes} />
          </>
        ) : (
          <div className="text-sm text-muted">
            <p>Mangler:</p>
            <ul className="mt-1 list-disc pl-5">
              {missing.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className={buttonClass("primary")} disabled={pending || unavailable}>
          {pending ? "Gemmer…" : list ? "Gem bestilling" : "Gem kladde"}
        </button>
        {!list && <p className="text-xs text-muted">Du kan gemme nu og svare på resten senere. Bestillingen kan sættes klar til bestilling, når alt er udfyldt.</p>}
        {unavailable && <p className="text-xs text-danger">Et produkt findes ikke i kataloget. Bed en admin om at rette det.</p>}
      </div>
    </form>
  );
}

/**
 * A question you can see, which also names its option group for screen readers. `recommended` marks the
 * standard choice; `more` hides the rarely needed ones until asked for (or already picked).
 */
function Question<T extends string>({
  label,
  hint,
  warning,
  recommended,
  more = [],
  options: all,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  warning?: string;
  recommended?: T;
  more?: readonly T[];
  options: readonly { value: T; label: string }[];
  value: T | null;
  onChange: (v: T) => void;
}) {
  const id = useId();
  const [showMore, setShowMore] = useState(false);
  const expanded = showMore || (value !== null && more.includes(value));
  const shown = all
    .filter((o) => expanded || !more.includes(o.value))
    .map((o) => (o.value === recommended ? { ...o, label: `${o.label} · anbefalet` } : o));
  return (
    <div className="space-y-1.5">
      <p id={id} className="text-sm">
        {label}
      </p>
      {hint && <p className="text-xs text-muted">{hint}</p>}
      <Segmented labelledBy={id} options={shown} value={value} onChange={onChange} />
      {more.length > 0 && !expanded && (
        <button type="button" className="text-xs text-muted underline underline-offset-2 hover:text-fg" onClick={() => setShowMore(true)}>
          Vis andre modeller
        </button>
      )}
      {warning && (
        <p role="alert" className="border-l-2 border-danger pl-2 text-sm text-danger">
          {warning}
        </p>
      )}
    </div>
  );
}

/**
 * The total so far, always in view while filling in the form: in the right margin on wide screens, as a slim
 * bar at the bottom otherwise. It steps aside once the shopping list itself is on screen.
 */
function RunningTotal({ listRef, totalOre, lineCount, missing }: { listRef: React.RefObject<HTMLElement | null>; totalOre: number | null; lineCount: number; missing: number }) {
  const [listVisible, setListVisible] = useState(false);
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setListVisible(entry.isIntersecting), { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, [listRef]);
  if (listVisible) return null;

  const summary =
    totalOre === null ? (missing === 1 ? "1 spørgsmål mangler" : `${missing} spørgsmål mangler`) : `${lineCount} ${lineCount === 1 ? "vare" : "varer"}`;
  return (
    <aside aria-label="Pris indtil nu" className="print:hidden">
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-bg/95 px-4 py-2 backdrop-blur min-[90rem]:hidden">
        <div className="mx-auto flex max-w-3xl items-center gap-3 text-sm">
          <span className="font-semibold tabular-nums">{totalOre === null ? "–" : formatKr(totalOre)}</span>
          <span className="text-muted">{summary}</span>
          <a href="#indkoebsliste" className="ml-auto text-xs underline underline-offset-2">
            Se listen
          </a>
        </div>
      </div>
      <div className="fixed top-28 left-[calc(50%+25rem)] z-20 hidden w-52 space-y-1 rounded-lg border border-line bg-bg p-3 text-sm min-[90rem]:block">
        <p className="text-xs text-muted">Pris indtil nu</p>
        <p className="text-lg font-semibold tabular-nums">{totalOre === null ? "–" : formatKr(totalOre)}</p>
        <p className="text-xs text-muted">{summary}</p>
        <a href="#indkoebsliste" className="text-xs underline underline-offset-2">
          Se listen
        </a>
      </div>
    </aside>
  );
}
