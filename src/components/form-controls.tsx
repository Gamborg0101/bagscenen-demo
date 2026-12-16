"use client";

import { useRef } from "react";
import { inputClass } from "./styles";

export function Label({ children, htmlFor }: { children: React.ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-1 block text-xs font-medium text-muted">
      {children}
    </label>
  );
}

export function TextInput({
  value,
  onChange,
  ...props
}: { value: string | null; onChange: (v: string) => void } & Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "value" | "onChange"
>) {
  return <input className={`${inputClass} aria-invalid:border-danger`} value={value ?? ""} onChange={(e) => onChange(e.target.value)} {...props} />;
}

export function TextArea({
  value,
  onChange,
  rows = 2,
  ...props
}: { value: string | null; onChange: (v: string) => void } & Omit<
  React.TextareaHTMLAttributes<HTMLTextAreaElement>,
  "value" | "onChange"
>) {
  return (
    <textarea
      className={`${inputClass} resize-y aria-invalid:border-danger`}
      rows={rows}
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value)}
      {...props}
    />
  );
}

/** Number input where empty means null. */
export function NumberInput({
  value,
  onChange,
  ...props
}: { value: number | null; onChange: (v: number | null) => void } & Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "value" | "onChange" | "type"
>) {
  return (
    <input
      type="number"
      inputMode="numeric"
      min={0}
      className={`${inputClass} tabular-nums`}
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value === "" ? null : Math.max(0, Math.floor(Number(e.target.value))))}
      {...props}
    />
  );
}

export function Stepper({
  label,
  value,
  onChange,
  min = 0,
  max = 50,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
}) {
  const btn = "grid size-8 place-items-center rounded-md border border-line text-base hover:bg-subtle disabled:opacity-30";
  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <span>{label}</span>
      <div className="flex items-center gap-2">
        <button type="button" className={btn} onClick={() => onChange(value - 1)} disabled={value <= min} aria-label={`Færre: ${label}`}>
          −
        </button>
        <span className="w-6 text-center tabular-nums" aria-live="polite">
          {value}
        </span>
        <button type="button" className={btn} onClick={() => onChange(value + 1)} disabled={value >= max} aria-label={`Flere: ${label}`}>
          +
        </button>
      </div>
    </div>
  );
}

/** Quick-pick values next to an input, e.g. 40 · 80 · 140 chairs. */
export function Chips<T extends string | number>({
  options,
  value,
  onPick,
  format = String,
}: {
  options: readonly T[];
  value: T | null;
  onPick: (v: T) => void;
  format?: (v: T) => string;
}) {
  return (
    <div className="mt-1.5 flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={String(o)}
          type="button"
          onClick={() => onPick(o)}
          className={`rounded-full border px-2.5 py-0.5 text-xs tabular-nums ${
            value === o ? "border-fg bg-fg text-bg" : "border-line text-muted hover:text-fg"
          }`}
        >
          {format(o)}
        </button>
      ))}
    </div>
  );
}

export function Toggle({
  label,
  checked,
  onChange,
  hint,
  id,
  invalid,
  describedBy,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  hint?: string;
  /** For a form that moves focus to a refused field. */
  id?: string;
  /** Marks the box invalid and points it at its message (`describedBy`: the message's id). */
  invalid?: boolean;
  describedBy?: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 py-1">
      <input
        type="checkbox"
        id={id}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className="mt-0.5 size-4 accent-current"
      />
      <span>
        {label}
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
    </label>
  );
}

/** A radio group as buttons: one tab stop, arrow keys move the choice (as with native radios). */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  labelledBy,
  invalid,
  describedBy,
  required,
}: {
  options: readonly { value: T; label: string }[];
  value: T | null;
  onChange: (v: T) => void;
  /** Marks the group invalid and points it at its message and hint (`describedBy`: their ids). */
  invalid?: boolean;
  describedBy?: string;
  required?: boolean;
} & ({ label: string; labelledBy?: never } | { labelledBy: string; label?: never })) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const selected = options.findIndex((o) => o.value === value);
  const tabStop = selected === -1 ? 0 : selected;

  function onKeyDown(e: React.KeyboardEvent, index: number) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return; // leave browser shortcuts (Alt+← is back) alone
    e.preventDefault();
    const next = (index + step + options.length) % options.length;
    onChange(options[next].value);
    buttons.current[next]?.focus();
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-labelledby={labelledBy}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      aria-required={required || undefined}
      className={`flex flex-wrap gap-1.5 ${invalid ? "rounded-md outline outline-offset-2 outline-danger" : ""}`}
    >
      {options.map((o, i) => (
        <button
          key={o.value}
          ref={(el) => {
            buttons.current[i] = el;
          }}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          tabIndex={i === tabStop ? 0 : -1}
          onKeyDown={(e) => onKeyDown(e, i)}
          onClick={() => onChange(o.value)}
          className={`rounded-md border px-2.5 py-1.5 text-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg ${
            value === o.value ? "border-fg bg-fg text-bg" : "border-line text-muted hover:text-fg"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
