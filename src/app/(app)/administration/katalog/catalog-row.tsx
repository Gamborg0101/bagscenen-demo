"use client";

import { useActionState } from "react";
import { buttonClass } from "@/components/styles";
import { updateCatalogItem, type CatalogState } from "./actions";

export function CatalogRow({ id, code, price, active, noDeliveryDate }: { id: string; code: string; price: string; active: boolean; noDeliveryDate: boolean }) {
  const [state, action, pending] = useActionState<CatalogState, FormData>(updateCatalogItem, {});
  const v = state.values;
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <label className="sr-only" htmlFor={`price-${code}`}>
        Pris for {code} i kr. ekskl. moms
      </label>
      <input
        id={`price-${code}`}
        name="price"
        defaultValue={v ? v.price : price}
        inputMode="decimal"
        className="w-24 rounded-md border border-line bg-field px-2 py-1 text-right text-sm tabular-nums"
        aria-invalid={state.error ? true : undefined}
      />
      <span className="text-xs text-muted">kr.</span>
      <label className="flex items-center gap-1 text-xs">
        <input type="checkbox" name="active" defaultChecked={v ? v.active : active} className="accent-current" /> I brug
      </label>
      <label className="flex items-center gap-1 text-xs">
        <input type="checkbox" name="noDeliveryDate" defaultChecked={v ? v.noDeliveryDate : noDeliveryDate} className="accent-current" /> Ingen leveringsdato
      </label>
      <button disabled={pending} className={buttonClass("secondary", "sm")}>
        {pending ? "Gemmer…" : "Gem (pris tjekket)"}
      </button>
      {state.error && (
        <span role="alert" className="w-full text-xs text-danger">
          {state.error}
        </span>
      )}
      {state.saved && !state.error && (
        <span role="status" className="text-xs text-muted">
          Gemt
        </span>
      )}
    </form>
  );
}
