import { formatShortDay } from "@/lib/datetime";
import { db } from "@/lib/db";
import { isDemo } from "@/lib/demo";
import { ORG } from "@/lib/org";
import { requireSignedIn } from "@/lib/session";
import { DeleteAccountForm, PasswordForm, ProfileForm } from "./forms";
import { revokeHelperKey } from "./helper-actions";
import { HelperKeyForm } from "./helper-key";

export const metadata = { title: "Profil · Bagscenen" };

export default async function ProfilePage() {
  const user = await requireSignedIn();
  const helper = user.role === "ADMIN" && !isDemo();
  const keys = helper
    ? await db.shopHelperToken.findMany({ where: { userId: user.id, revokedAt: null }, orderBy: { createdAt: "asc" }, select: { id: true, createdAt: true, lastUsedAt: true } })
    : [];

  return (
    <div className="space-y-10">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Profil</h1>
          <p className="text-xs text-muted">{user.email}</p>
        </div>
      </div>

      <Block title="Oplysninger">
        <ProfileForm firstName={user.firstName} lastName={user.lastName} phone={user.phone} />
      </Block>

      <Block title="Skift adgangskode">
        <PasswordForm email={user.email} />
      </Block>

      {helper && (
        <Block title="Pristjek af webshoppen">
          <div className="space-y-3 text-sm">
            <p className="text-muted">
              Pristjekket læser priserne i {ORG.itShop} i et Chrome-vindue, hvor du er logget ind, og sender dem hertil med
              en nøgle. Små ændringer gemmes; resten står på Katalog. Bagscenen gemmer aldrig dit login til webshoppen. Lav en
              nøgle, og gem den i filen ~/.config/bagscenen/price-check-key på den computer, der kører tjekket.
            </p>
            {keys.length > 0 && (
              <ul className="divide-y divide-line border-y border-line">
                {keys.map((k) => (
                  <li key={k.id} className="flex items-center justify-between gap-3 py-2">
                    <span className="text-xs text-muted">
                      Lavet {formatShortDay(k.createdAt)} · {k.lastUsedAt ? `brugt ${formatShortDay(k.lastUsedAt)}` : "ikke brugt endnu"}
                    </span>
                    <form action={revokeHelperKey}>
                      <input type="hidden" name="id" value={k.id} />
                      <button className="text-xs text-danger underline underline-offset-2">Tilbagekald</button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
            <HelperKeyForm />
          </div>
        </Block>
      )}

      {/* "Dine data" (download via /profil/mine-data) is hidden while Bagscenen is an internal tool; the route
          still works for the signed-in user. Render the block again to bring it back. */}

      <Block title="Slet konto">
        <p className="mb-3 text-muted">
          Dit navn, din mail og dit telefonnummer slettes, og du bliver fjernet fra kommende arrangementer. Tidligere
          arrangementer bevares anonymt.
        </p>
        <DeleteAccountForm />
      </Block>
    </div>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="max-w-sm">
      <h2 className="mb-3 text-xs font-medium tracking-wide text-muted uppercase">{title}</h2>
      {children}
    </section>
  );
}
