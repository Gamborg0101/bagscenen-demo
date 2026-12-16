import { buttonClass } from "@/components/styles";
import { formatStamp } from "@/lib/datetime";
import { db } from "@/lib/db";
import { displayName } from "@/lib/events/view";
import { RETENTION } from "@/lib/retention";
import { requireAdmin } from "@/lib/session";
import { markErrorsSeen } from "./actions";
import { RetentionButton } from "./retention-button";

export const metadata = { title: "Log · Bagscenen" };

const ACTION_LABEL: Record<string, string> = {
  "user.signup": "Oprettede konto",
  "user.bootstrap_admin": "Blev første admin",
  "user.login": "Loggede ind",
  "user.approve": "Godkendte bruger",
  "user.reject": "Afviste tilmelding",
  "user.disable": "Deaktiverede bruger",
  "user.enable": "Genaktiverede bruger",
  "user.erase": "Slettede brugerdata",
  "user.self_delete": "Slettede egen konto",
  "user.reset_link": "Oprettede nulstillingslink",
  "user.password_reset": "Nulstillede adgangskode",
  "user.password_change": "Skiftede adgangskode",
  "user.profile_update": "Opdaterede profil",
  "user.data_export": "Hentede egne data",
  "user.role.admin": "Gjorde til admin",
  "user.role.lead": "Gjorde til tovholder",
  "user.role.helper": "Gjorde til medhjælper",
  "user.role.administration": "Gjorde til administration",
  "user.area.administration": "Flyttede til administration",
  "user.area.teknik": "Flyttede til teknik",
  "event.create": "Oprettede arrangement",
  "event.update": "Redigerede arrangement",
  "event.delete": "Slettede kladde",
  "invitation.create": "Inviterede medhjælpere",
  "invitation.remove": "Fjernede invitation",
  "invitation.accept": "Sagde ja",
  "invitation.decline": "Meldte fra",
  "invitation.coordinator_update": "Rettede en medhjælpers vagter",
  "invitation.coordinator_decline": "Meldte en medhjælper fra",
  "invitation.partial_approve": "Godkendte et eget tidsrum",
  "invitation.partial_reject": "Afviste et eget tidsrum",
  "request.create": "Oprettede bestillingslink",
  "request.submit": "Arrangør sendte bestilling",
  "request.convert": "Oprettede arrangement fra bestilling",
  "request.archive": "Arkiverede bestilling",
  "plan.create": "Oprettede kanalplan",
  "plan.update": "Gemte kanalplan",
  "plan.delete": "Slettede kanalplan",
  "plan.share.on": "Delte kanalplan (QR)",
  "plan.share.new": "Lavede nyt kanalplan-link",
  "plan.share.off": "Slog deling af kanalplan fra",
  "techrider.upload": "Uploadede techrider",
  "techrider.delete": "Fjernede techrider",
  "order.create": "Oprettede computerbestilling",
  "order.update": "Rettede computerbestilling",
  "order.status.draft": "Satte computerbestilling tilbage til kladde",
  "order.status.submitted": "Computerbestilling klar til bestilling",
  "order.status.ordered": "Markerede computerbestilling som bestilt",
  "order.status.delivered": "Markerede computerbestilling som leveret",
  "order.status.cancelled": "Annullerede computerbestilling",
  "retention.run": "Automatisk oprydning",
  "errors.seen": "Markerede fejl som set",
  "catalog.update": "Opdaterede katalogpris",
  "catalog.helper.prices": "Pristjekket tjekkede priserne",
  "shopHelper.token.create": "Lavede en nøgle til pristjekket",
  "shopHelper.token.revoke": "Tilbagekaldte en nøgle til pristjekket",
  "order.note.add": "Skrev en note på en computerbestilling",
  "order.note.delete": "Slettede en note på en computerbestilling",
  "secEvent.create": "Oprettede et sekretariatsarrangement",
  "secEvent.update": "Rettede et sekretariatsarrangement",
  "secEvent.link": "Koblede et sekretariatsarrangement til teknik",
  "secEvent.unlink": "Fjernede koblingen mellem sekretariat og teknik",
  "departmentHead.add": "Tilføjede en afdelingsleder",
  "departmentHead.update": "Rettede en afdelingsleder",
  "departmentHead.delete": "Slettede en afdelingsleder",
};

export default async function AuditLogPage() {
  await requireAdmin();
  const errors = await db.errorEvent.findMany({ orderBy: { createdAt: "desc" }, take: 50 });
  const unseen = errors.filter((e) => !e.seenAt).length;
  const entries = await db.auditLog.findMany({
    orderBy: { createdAt: "desc" },
    take: 300,
    include: { actor: { select: { firstName: true, lastName: true, anonymizedAt: true } } },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Log</h1>
        <p className="text-xs text-muted">
          Hvem har gjort hvad. Gemmes i {RETENTION.auditLogDays} dage. Indeholder ingen personoplysninger ud over hvem, der
          handlede.
        </p>
      </div>

      <section className="space-y-2" aria-labelledby="errors-title">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="errors-title" className="text-xs font-medium tracking-wide text-muted uppercase">
            Fejl i appen {unseen > 0 && <span className="text-danger">· {unseen} nye</span>}
          </h2>
          {unseen > 0 && (
            <form action={markErrorsSeen} className="ml-auto">
              <button className={buttonClass("secondary", "sm")}>Markér alle som set</button>
            </form>
          )}
        </div>
        <p className="text-xs text-muted">
          Fejl på serveren, gemt i {RETENTION.errorDays} dage uden personoplysninger. Når en bruger sender dig en fejlkode, står
          den her.
        </p>
        {errors.length === 0 ? (
          <p className="text-xs text-muted">Ingen fejl.</p>
        ) : (
          <ul className="divide-y divide-line border-y border-line">
            {errors.map((e) => (
              <li key={e.id} className={`space-y-0.5 py-2 text-xs ${e.seenAt ? "text-muted" : ""}`}>
                <p className="flex flex-wrap gap-x-3">
                  <span className="tabular-nums">{formatStamp(e.createdAt)}</span>
                  <span className="font-medium">{e.path}</span>
                  <span>{e.kind}</span>
                  {e.digest && <span className="font-mono">fejlkode {e.digest}</span>}
                  {!e.seenAt && <span className="text-danger">ny</span>}
                </p>
                <p className="font-mono break-all">
                  {e.name}: {e.message}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-xs font-medium tracking-wide text-muted uppercase">Oprydning</h2>
        <p className="text-xs text-muted">
          Kører automatisk hver nat: sletter ikke-godkendte tilmeldinger efter {RETENTION.pendingSignupDays} dage,
          anonymiserer deaktiverede brugere efter {RETENTION.disabledUserDays} dage, og fjerner kontaktpersoner og noter{" "}
          {RETENTION.eventPersonalDataDays} dage efter et arrangement.
        </p>
        <RetentionButton />
      </section>

      <ul className="divide-y divide-line border-y border-line">
        {entries.map((e) => (
          <li key={e.id} className="flex gap-3 py-2 text-xs">
            <span className="w-28 shrink-0 text-muted tabular-nums">{formatStamp(e.createdAt)}</span>
            <span className="min-w-0 flex-1">
              <span className="font-medium">{e.actorId ? displayName(e.actor) : "System"}</span>{" "}
              <span className="text-muted">{ACTION_LABEL[e.action] ?? e.action}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
