// Plain building blocks for the administration forms (computer orders, events). No hooks: usable from server and client components.

/** `intro` says in one line what the block is about; `muted` sets "what's there today" apart from what is ordered. */
export function Block({ title, intro, muted = false, children }: { title: string; intro?: string; muted?: boolean; children: React.ReactNode }) {
  return (
    <section className={`space-y-4 ${muted ? "rounded-lg bg-subtle p-3" : ""}`}>
      <div className="border-b border-line pb-1">
        <h2 className="text-xs font-medium tracking-wide text-muted uppercase">{title}</h2>
        {intro && <p className="mt-0.5 text-sm text-muted">{intro}</p>}
      </div>
      {children}
    </section>
  );
}

export function FieldError({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <p id={id} className="mt-1 text-xs text-danger">
      {children}
    </p>
  );
}
