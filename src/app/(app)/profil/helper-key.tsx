"use client";

import { useActionState } from "react";
import { FormMessage, SubmitButton } from "@/components/ui";
import { createHelperKey, type HelperKeyState } from "./helper-actions";

/** Creates a key and shows it once, to save where the price check reads it. */
export function HelperKeyForm() {
  const [state, action] = useActionState<HelperKeyState, FormData>(createHelperKey, {});
  return (
    <form action={action} className="space-y-3">
      <FormMessage error={state.error} />
      {state.key ? (
        <div className="space-y-1.5">
          <label htmlFor="helper-key" className="text-xs font-medium">
            Din nye nøgle – kopiér den nu, den vises kun én gang
          </label>
          <input
            id="helper-key"
            readOnly
            value={state.key}
            onFocus={(e) => e.currentTarget.select()}
            className="w-full rounded-md border border-line bg-subtle px-2 py-1.5 font-mono text-sm"
          />
        </div>
      ) : (
        <SubmitButton variant="secondary">Lav en nøgle</SubmitButton>
      )}
    </form>
  );
}
