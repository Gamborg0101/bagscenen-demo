"use client";

import { useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import type { OrderStatus } from "@prisma/client";
import { buttonClass } from "@/components/styles";
import { nextStatuses, TO_STATUS_LABEL, type ManualStatus } from "@/lib/orders/status";
import { setOrderStatus } from "./actions";

/** The steps that ask first: cancelling is final, and "Bestil" starts the ordering in the webshop. */
const CONFIRM = {
  CANCELLED: { text: "Annullér bestillingen? Det kan ikke fortrydes.", yes: "Ja, annullér", no: "Behold den", danger: true },
  ORDERED: { text: "Du sætter gang i bestillingen nu. Er du sikker?", yes: "Ja, bestil", no: "Fortryd", danger: false },
} as const;
type Confirmed = keyof typeof CONFIRM;
const asksFirst = (s: ManualStatus): s is Confirmed => s in CONFIRM;

/** One tap to the next step; cancelling and ordering ask first. A half-answered draft can't be marked ready yet. */
export function StatusButtons({
  orderId,
  status,
  ready,
  size = "md",
}: {
  orderId: string;
  status: OrderStatus;
  ready: boolean;
  size?: "md" | "sm";
}) {
  // Tied to the status it was opened on: once the step is saved and the page shows the new status, it is gone.
  const [asking, setAsking] = useState<{ step: Confirmed; from: OrderStatus } | null>(null);
  const confirming = asking?.from === status ? asking.step : null;
  const setConfirming = (step: Confirmed | null) => setAsking(step && { step, from: status });
  const opener = useRef<Partial<Record<Confirmed, HTMLButtonElement | null>>>({});
  const keep = () => {
    const back = confirming;
    setConfirming(null);
    requestAnimationFrame(() => back && opener.current[back]?.focus());
  };
  const next = nextStatuses(status).filter((s) => ready || s !== "SUBMITTED");
  if (next.length === 0) return null;

  if (confirming) {
    const c = CONFIRM[confirming];
    return (
      <form action={setOrderStatus} onKeyDown={(e) => e.key === "Escape" && keep()} className="flex flex-wrap items-center gap-2 print:hidden">
        <input type="hidden" name="orderId" value={orderId} />
        <input type="hidden" name="status" value={confirming} />
        {c.danger ? (
          <p role="alert" className="text-sm text-danger">
            {c.text}
          </p>
        ) : (
          <p className="text-sm">{c.text}</p>
        )}
        <StatusSubmit className={buttonClass(c.danger ? "danger" : "primary", size)}>{c.yes}</StatusSubmit>
        <button type="button" autoFocus className={buttonClass("secondary", size)} onClick={keep}>
          {c.no}
        </button>
      </form>
    );
  }

  return (
    <div className="flex flex-wrap gap-2 print:hidden">
      {next.map((s, i) =>
        asksFirst(s) ? (
          <button
            key={s}
            ref={(el) => {
              opener.current[s] = el;
            }}
            type="button"
            className={buttonClass(s === "CANCELLED" ? "danger" : i === 0 ? "primary" : "secondary", size)}
            onClick={() => setConfirming(s)}
          >
            {TO_STATUS_LABEL[s]}
          </button>
        ) : (
          <form key={s} action={setOrderStatus}>
            <input type="hidden" name="orderId" value={orderId} />
            <input type="hidden" name="status" value={s} />
            <StatusSubmit className={buttonClass(i === 0 ? "primary" : "secondary", size)}>{TO_STATUS_LABEL[s]}</StatusSubmit>
          </form>
        ),
      )}
    </div>
  );
}

/** Disabled while its form is saving, so a double click can't send the step twice. */
function StatusSubmit({ className, children }: { className: string; children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} aria-busy={pending || undefined} className={className}>
      {pending ? "Gemmer…" : children}
    </button>
  );
}
