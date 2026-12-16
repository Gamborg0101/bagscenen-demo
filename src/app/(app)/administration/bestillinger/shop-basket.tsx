"use client";

import { useOptimistic, useState, useTransition } from "react";
import { basketProgressText } from "@/lib/orders/basket";
import { setLineInBasket } from "./actions";

export type BasketLine = { id: string; name: string; option: string | null; quantity: number; url: string | null; checked: boolean };

/**
 * "Bestil i webshoppen": each line links to its product page with what to pick, and is ticked off once it is in
 * the basket. The ticks are saved, so a colleague sees how far it is. Bagscenen never touches the basket itself.
 */
export function ShopBasket({ lines }: { lines: BasketLine[] }) {
  const [optimistic, setChecked] = useOptimistic(lines, (state, { id, checked }: { id: string; checked: boolean }) =>
    state.map((l) => (l.id === id ? { ...l, checked } : l)),
  );
  // One tick at a time, so two quick taps can't race each other.
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const done = optimistic.filter((l) => l.checked).length;

  const toggle = (id: string, checked: boolean) => {
    setError(null);
    startTransition(async () => {
      setChecked({ id, checked });
      const fd = new FormData();
      fd.set("lineId", id);
      fd.set("checked", String(checked));
      const res = await setLineInBasket(fd);
      if (res.error) setError(res.error);
    });
  };

  return (
    <section className="space-y-2 print:hidden" aria-labelledby="shop-basket">
      <h2 id="shop-basket" className="text-xs font-medium tracking-wide text-muted uppercase">
        Bestil i webshoppen
      </h2>
      <p className={done === optimistic.length ? "text-sm font-medium text-ok" : "text-sm text-muted"} aria-live="polite">
        {basketProgressText(done, optimistic.length)}
      </p>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <ul className="divide-y divide-line border-y border-line">
        {optimistic.map((l) => (
          <li key={l.id} className="flex flex-col gap-1 py-2 sm:flex-row sm:items-center sm:gap-4">
            <div className="min-w-0 flex-1 text-sm">
              <p className={l.checked ? "font-medium text-muted line-through" : "font-medium"}>{l.name}</p>
              <p className="text-xs">Antal: {l.quantity}</p>
              {l.option && <p className="text-xs">Vælg: {l.option}</p>}
            </div>
            <div className="flex flex-wrap items-center gap-x-4">
              {l.url ? (
                <a href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-sm underline underline-offset-2 hover:text-muted">
                  Åbn i webshoppen
                </a>
              ) : (
                <span className="inline-flex min-h-11 items-center text-sm text-muted">Find den i webshoppen</span>
              )}
              <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-5 accent-current"
                  checked={l.checked}
                  disabled={pending}
                  aria-busy={pending || undefined}
                  onChange={(e) => toggle(l.id, e.target.checked)}
                />
                Lagt i kurv
              </label>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
