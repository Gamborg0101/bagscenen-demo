"use client";

import { useActionState } from "react";
import { buttonClass, inputClass } from "@/components/styles";
import { addDepartmentHead, updateDepartmentHead, type HeadState } from "./actions";

export function AddHeadForm() {
  const [state, action, pending] = useActionState<HeadState, FormData>(addDepartmentHead, {});
  return (
    <form action={action} key={state.saved} className="flex flex-wrap items-end gap-2">
      <label className="space-y-1 text-sm">
        <span className="block">Navn</span>
        <input name="name" defaultValue={state.values?.name} required maxLength={120} className={`${inputClass} sm:w-56`} autoComplete="off" />
      </label>
      <label className="space-y-1 text-sm">
        <span className="block">Institut / afdeling (valgfri)</span>
        <input name="department" defaultValue={state.values?.department} maxLength={200} className={`${inputClass} sm:w-56`} autoComplete="off" />
      </label>
      <button disabled={pending} className={buttonClass("primary")}>
        {pending ? "Tilføjer…" : "Tilføj"}
      </button>
      {state.error && (
        <p role="alert" className="w-full text-sm text-danger">
          {state.error}
        </p>
      )}
    </form>
  );
}

export function EditHeadForm({ id, name, department, active }: { id: string; name: string; department: string | null; active: boolean }) {
  const [state, action, pending] = useActionState<HeadState, FormData>(updateDepartmentHead, {});
  const v = state.values;
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <input name="name" defaultValue={v ? v.name : name} required maxLength={120} aria-label="Navn" className={`${inputClass} sm:w-56`} />
      <input name="department" defaultValue={v ? v.department : (department ?? "")} maxLength={200} aria-label={`Institut / afdeling for ${name}`} className={`${inputClass} sm:w-56`} />
      <label className="flex items-center gap-1 text-sm">
        <input type="checkbox" name="active" defaultChecked={v ? v.active : active} className="accent-current" /> Kan vælges
      </label>
      <button disabled={pending} className={buttonClass("secondary", "sm")}>
        {pending ? "Gemmer…" : "Gem"}
      </button>
      {state.error && (
        <span role="alert" className="w-full text-sm text-danger">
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
