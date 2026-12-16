import Link from "next/link";
import { redirect } from "next/navigation";
import { buttonClass } from "@/components/styles";
import { devAutoLogin, isDemo } from "@/lib/demo";
import { currentUser } from "@/lib/session";
import { demoLoginAction } from "../actions";
import { AutoSubmit } from "./auto-submit";
import { LoginForm } from "./login-form";

export const metadata = { title: "Log ind · Bagscenen" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ nulstillet?: string; next?: string; demo?: string; skift?: string }>;
}) {
  const user = await currentUser();
  const { nulstillet, next, demo, skift } = await searchParams;
  if (user && user.status !== "DISABLED" && !user.anonymizedAt) redirect("/");

  if (isDemo()) {
    return <DemoLogin failed={demo === "fejl"} autoLogin={devAutoLogin() && !skift && !demo} />;
  }

  return (
    <>
      <h1 className="mb-6 text-xl font-semibold tracking-tight">Log ind</h1>
      <LoginForm reset={nulstillet === "1"} next={next ?? "/"} />
      <p className="mt-6 text-xs text-muted">
        Ny medhjælper?{" "}
        <Link href="/opret" className="text-fg underline underline-offset-2">
          Opret konto
        </Link>{" "}
        ·{" "}
        <Link href="/kom-godt-i-gang" className="text-fg underline underline-offset-2">
          Kom godt i gang
        </Link>
      </p>
      <p className="mt-2 text-xs text-muted">
        Glemt adgangskoden? Kontakt din koordinator, så får du et nyt link.
      </p>
    </>
  );
}

function DemoLogin({ failed, autoLogin }: { failed: boolean; autoLogin: boolean }) {
  return (
    <>
      <h1 className="mb-2 text-xl font-semibold tracking-tight">Prøv Bagscenen</h1>
      <p className="mb-6 text-muted">
        Et værktøj til at planlægge studentermedhjælpere til arrangementer og til at bestille computerudstyr til nye medarbejdere. Dette er en demo med opdigtede personer og
        arrangementer — alt nulstilles hver nat, så du kan trygt klikke rundt.
      </p>
      {failed && <p className="mb-4 text-xs text-danger">Det lykkedes ikke at logge ind. Vent lidt og prøv igen.</p>}
      <div className="space-y-3">
        <form action={demoLoginAction} id="demo-coordinator">
          {autoLogin && <AutoSubmit formId="demo-coordinator" />}
          <input type="hidden" name="role" value="coordinator" />
          <button className={`${buttonClass("primary")} w-full`}>Prøv som koordinator</button>
          <p className="mt-1 text-xs text-muted">Teknik og administration: opret arrangementer, sæt folk på vagter, og se alle computerbestillinger.</p>
        </form>
        <form action={demoLoginAction}>
          <input type="hidden" name="role" value="helper" />
          <button className={`${buttonClass("secondary")} w-full`}>Prøv som medhjælper (teknik)</button>
          <p className="mt-1 text-xs text-muted">Tag vagter eller sig “kan ikke”, og se hvem du er på med.</p>
        </form>
        <form action={demoLoginAction}>
          <input type="hidden" name="role" value="administration" />
          <button className={`${buttonClass("secondary")} w-full`}>Prøv som sekretær (administration)</button>
          <p className="mt-1 text-xs text-muted">Bestil computer og udstyr til en ny medarbejder.</p>
        </form>
      </div>
      <p className="mt-6 text-xs text-muted">
        Appen er på dansk.{" "}
        <Link href="/kom-godt-i-gang" className="text-fg underline underline-offset-2">
          Kom godt i gang
        </Link>
      </p>
    </>
  );
}
