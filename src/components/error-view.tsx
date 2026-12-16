"use client";

import Link from "next/link";
import { buttonClass } from "./styles";

/** What a user sees when something breaks: what to do, and a code the admin can look up on the log page. */
export function ErrorView({ digest, reset }: { digest?: string; reset?: () => void }) {
  return (
    <div className="mx-auto max-w-md space-y-4 py-12">
      <h1 className="text-xl font-semibold tracking-tight">Der skete en fejl</h1>
      <p className="text-muted">
        Prøv igen om lidt. Hvis det bliver ved, så send fejlkoden til en admin, så kan de se, hvad der skete.
      </p>
      {digest && (
        <p className="text-sm">
          Fejlkode: <code className="rounded bg-subtle px-1.5 py-0.5 font-mono">{digest}</code>
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {reset && (
          <button type="button" className={buttonClass("primary")} onClick={reset}>
            Prøv igen
          </button>
        )}
        <Link href="/" className={buttonClass("secondary")}>
          Til forsiden
        </Link>
      </div>
    </div>
  );
}
