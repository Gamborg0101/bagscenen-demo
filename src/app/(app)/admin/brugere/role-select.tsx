"use client";

import { useActionState, useState } from "react";
import type { Role } from "@prisma/client";
import { buttonClass } from "@/components/styles";
import { ROLE_LABEL } from "@/lib/roles";
import { setUserRole, type RoleState } from "./actions";

/**
 * Changing the role saves straight away, except a move between teknik and administration: that ends the
 * user's sessions, so it asks first (an arrow key on a closed select is enough to change it).
 */
export function RoleSelect({ userId, role, name }: { userId: string; role: Role; name: string }) {
  const [state, action] = useActionState<RoleState, FormData>(setUserRole, {});
  // Remounting the select shows the role the user really has: after a save, a refusal or "Fortryd".
  const [undone, setUndone] = useState(0);
  const version = `${role}-${state.refusedAt ?? 0}-${undone}`;
  const [asking, setAsking] = useState<{ to: Role; version: string } | null>(null);
  const confirming = asking?.version === version ? asking.to : null;

  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="userId" value={userId} />
      <select
        name="role"
        defaultValue={role}
        key={version}
        aria-label={`Rolle for ${name}`}
        className="rounded-md border border-line bg-bg px-2 py-1.5 text-xs"
        onChange={(e) => {
          const to = e.currentTarget.value as Role;
          if ((to === "ADMINISTRATION") !== (role === "ADMINISTRATION")) setAsking({ to, version });
          else e.currentTarget.form?.requestSubmit();
        }}
      >
        {(Object.keys(ROLE_LABEL) as Role[]).map((r) => (
          <option key={r} value={r}>
            {ROLE_LABEL[r]}
          </option>
        ))}
      </select>
      {confirming && (
        <>
          <span role="alert" className="text-xs">
            Flyt brugeren til {confirming === "ADMINISTRATION" ? "administration" : "teknik"}? Brugeren bliver logget ud.
          </span>
          <button autoFocus className={buttonClass("primary", "sm")}>
            Ja, flyt
          </button>
          <button type="button" className={buttonClass("secondary", "sm")} onClick={() => setUndone((n) => n + 1)}>
            Fortryd
          </button>
        </>
      )}
      {state.error && (
        <span role="alert" className="text-xs text-danger">
          {state.error}
        </span>
      )}
    </form>
  );
}
