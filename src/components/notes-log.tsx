"use client";

import { useState, useTransition } from "react";
import { TextArea } from "./form-controls";
import { buttonClass } from "./styles";

export type NoteView = { id: string; author: string; when: string; body: string; canDelete: boolean };

type NoteResult = { error?: string };

/**
 * A shared notes log: on an event, helpers record agreements with the organiser; on a computer order,
 * secretaries note what happened ("bestilt 3/12, skærmen mangler"). The page passes the actions to use
 * (bound to its event or order) and the wording.
 */
export function NotesLog({
  notes,
  canWrite,
  add,
  remove,
  title = "Aftaler & noter",
  hint = "Skriv det ned, når I aftaler noget med arrangøren — så kan alle følge med.",
  placeholder = "Fx: Aftalt med arrangøren, at scenen skal stå klar kl. 14",
}: {
  notes: NoteView[];
  canWrite: boolean;
  add: (body: string) => Promise<NoteResult>;
  remove: (noteId: string) => Promise<NoteResult>;
  title?: string;
  hint?: string;
  placeholder?: string;
}) {
  const [body, setBody] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  return (
    <section className="border-t border-line pt-5">
      <h2 className="mb-1 text-sm font-semibold tracking-wide uppercase">{title}</h2>
      <p className="mb-3 text-xs text-muted">{hint}</p>

      {canWrite && (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            setError(undefined);
            start(async () => {
              const res = await add(body);
              if (res.error) setError(res.error);
              else setBody("");
            });
          }}
        >
          <TextArea aria-label="Ny note" placeholder={placeholder} value={body} onChange={setBody} />
          <button className={buttonClass("secondary")} disabled={pending || !body.trim()}>
            {pending ? "Gemmer …" : "Tilføj note"}
          </button>
        </form>
      )}
      {/* Outside the form: a failed delete must show even for someone who can't add notes. */}
      {error && (
        <p role="alert" className="mt-2 text-xs text-danger">
          {error}
        </p>
      )}

      {notes.length > 0 && (
        <ul className="mt-4 space-y-3">
          {notes.map((n) => (
            <li key={n.id} className="border-l-2 border-line pl-3">
              <p className="text-xs text-muted">
                <span className="font-medium text-fg">{n.author}</span> · {n.when}
                {n.canDelete && (
                  <button
                    type="button"
                    className="ml-2 hover:text-danger disabled:opacity-50"
                    disabled={pending}
                    onClick={() =>
                      start(async () => {
                        setError(undefined);
                        const res = await remove(n.id);
                        if (res.error) setError(res.error);
                      })
                    }
                  >
                    Slet
                  </button>
                )}
              </p>
              <p className="whitespace-pre-wrap">{n.body}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
