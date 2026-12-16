import type { User } from "@prisma/client";
import { buttonClass } from "@/components/styles";
import { db } from "@/lib/db";
import { canManageUser } from "@/lib/permissions";
import { ROLE_LABEL } from "@/lib/roles";
import { requireTeknik, type CurrentUser } from "@/lib/session";
import { approveUser, eraseUser, rejectUser, setUserStatus } from "./actions";
import { ResetLinkButton } from "./reset-link-button";
import { RoleSelect } from "./role-select";

export const metadata = { title: "Brugere · Bagscenen" };

type Row = Pick<User, "id" | "firstName" | "lastName" | "email" | "phone" | "role" | "status">;

export default async function UsersPage() {
  const actor = await requireTeknik("LEAD");
  const isAdmin = actor.role === "ADMIN";
  const users = await db.user.findMany({
    // Tovholdere work in teknik: they don't see the secretaries, and only ADMIN approves signups.
    where: { anonymizedAt: null, ...(isAdmin ? {} : { role: { not: "ADMINISTRATION" }, status: { not: "PENDING" } }) },
    orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
    select: { id: true, firstName: true, lastName: true, email: true, phone: true, role: true, status: true },
  });

  const pending = users.filter((u) => u.status === "PENDING");
  const active = users.filter((u) => u.status === "ACTIVE");
  const disabled = users.filter((u) => u.status === "DISABLED");

  return (
    <div className="space-y-10">
      <div className="space-y-3">
        <h1 className="text-xl font-semibold tracking-tight">Brugere</h1>
        <details className="rounded-lg border border-line text-sm">
          <summary className="cursor-pointer px-3 py-2 text-muted hover:text-fg">Hvad kan de forskellige roller?</summary>
          <dl className="grid gap-x-3 gap-y-1.5 px-3 pb-3 sm:grid-cols-[auto_1fr]">
            <dt className="font-medium">Medhjælper</dt>
            <dd className="text-muted">Ser kommende arrangementer, tager vagter eller siger “kan ikke”, og kan redigere kanalplaner på de arrangementer, de er på.</dd>
            <dt className="font-medium">Tovholder</dt>
            <dd className="text-muted">Som medhjælper, og kan desuden oprette og redigere arrangementer og bestillinger, sætte folk på vagter og lave nulstillingslinks til medhjælpere.</dd>
            <dt className="font-medium">Administration</dt>
            <dd className="text-muted">Afdelingssekretærer. Ser computerbestillinger til nye medarbejdere og sekretariatets egne arrangementer — ikke teknikkens arrangementer eller vagter.</dd>
            <dt className="font-medium">Admin</dt>
            <dd className="text-muted">Ser begge dele, godkender nye brugere og vælger, om de hører til teknik eller administration, ændrer roller, ser loggen og sletter deaktiverede brugeres data.</dd>
          </dl>
        </details>
      </div>

      {isAdmin && (
      <Section title="Afventer godkendelse" count={pending.length} empty="Ingen nye tilmeldinger.">
        {pending.map((u) => (
          <UserRow key={u.id} user={u}>
            <IdForm action={approveUser} userId={u.id}>
              <select name="area" defaultValue="teknik" aria-label="Område" className="rounded-md border border-line bg-bg px-2 py-1.5 text-xs">
                <option value="teknik">Teknik (medhjælper)</option>
                <option value="administration">Administration</option>
              </select>
              <button className={buttonClass("primary", "sm")}>Godkend</button>
            </IdForm>
            <IdForm action={rejectUser} userId={u.id}>
              <button className={buttonClass("danger", "sm")}>Afvis</button>
            </IdForm>
          </UserRow>
        ))}
      </Section>
      )}

      <Section title="Aktive" count={active.length} empty="Ingen aktive brugere.">
        {active.map((u) => (
          <UserRow key={u.id} user={u}>
            {canManageUser(actor, u) && <ManageActions actor={actor} user={u} />}
          </UserRow>
        ))}
      </Section>

      {disabled.length > 0 && (
        <Section title="Deaktiverede" count={disabled.length}>
          {disabled.map((u) => (
            <UserRow key={u.id} user={u} dim>
              {canManageUser(actor, u) && (
                <>
                  <IdForm action={setUserStatus} userId={u.id}>
                    <input type="hidden" name="status" value="ACTIVE" />
                    <button className={buttonClass("secondary", "sm")}>Genaktivér</button>
                  </IdForm>
                  {actor.role === "ADMIN" && (
                    <IdForm action={eraseUser} userId={u.id}>
                      <button className={buttonClass("danger", "sm")} title="Sletter navn, mail og telefon permanent">
                        Slet data
                      </button>
                    </IdForm>
                  )}
                </>
              )}
            </UserRow>
          ))}
        </Section>
      )}
    </div>
  );
}

function ManageActions({ actor, user }: { actor: CurrentUser; user: Row }) {
  return (
    <>
      {actor.role === "ADMIN" && (
        <RoleSelect userId={user.id} role={user.role} name={`${user.firstName} ${user.lastName}`} />
      )}
      <ResetLinkButton userId={user.id} />
      <IdForm action={setUserStatus} userId={user.id}>
        <input type="hidden" name="status" value="DISABLED" />
        <button className={buttonClass("danger", "sm")}>Deaktivér</button>
      </IdForm>
    </>
  );
}

function Section({
  title,
  count,
  empty,
  children,
}: {
  title: string;
  count: number;
  empty?: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <h2 className="mb-2 text-xs font-medium tracking-wide text-muted uppercase">
        {title} <span className="tabular-nums">({count})</span>
      </h2>
      {count === 0 ? (
        <p className="text-muted">{empty}</p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">{children}</ul>
      )}
    </section>
  );
}

function UserRow({ user, dim, children }: { user: Row; dim?: boolean; children?: React.ReactNode }) {
  return (
    <li className={`flex flex-col gap-3 py-3 sm:flex-row sm:items-center ${dim ? "opacity-60" : ""}`}>
      <div className="min-w-0 flex-1">
        <p className="font-medium">
          {user.firstName} {user.lastName}
          {user.role !== "HELPER" && (
            <span className="ml-2 rounded border border-line px-1.5 py-0.5 text-xs font-normal text-muted">
              {ROLE_LABEL[user.role]}
            </span>
          )}
        </p>
        <p className="truncate text-xs text-muted">
          <a href={`mailto:${user.email}`} className="hover:text-fg">
            {user.email}
          </a>
          {" · "}
          <a href={`tel:${user.phone}`} className="hover:text-fg">
            {user.phone}
          </a>
        </p>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </li>
  );
}

function IdForm({
  action,
  userId,
  children,
}: {
  action: (formData: FormData) => Promise<void>;
  userId: string;
  children: React.ReactNode;
}) {
  return (
    <form action={action} className="flex items-center gap-2">
      <input type="hidden" name="userId" value={userId} />
      {children}
    </form>
  );
}
