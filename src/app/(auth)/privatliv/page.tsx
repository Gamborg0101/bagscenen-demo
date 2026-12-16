import Link from "next/link";
import { ORG } from "@/lib/org";
import { RETENTION } from "@/lib/retention";

export const metadata = { title: "Privatliv · Bagscenen" };

// Information per GDPR art. 13. Keep in sync with docs/gdpr/.
export default function PrivacyPage() {
  const contact = process.env.PRIVACY_CONTACT_EMAIL;
  const r = RETENTION;

  return (
    <article className="space-y-6 leading-relaxed">
      <header className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight">Privatlivsinformation</h1>
        <p className="text-muted">Sådan behandler Bagscenen personoplysninger.</p>
      </header>

      <Section title="Dataansvarlig">
        <p>
          {ORG.name} er dataansvarlig for oplysningerne i Bagscenen. Spørgsmål rettes til koordinatoren
          {contact ? (
            <>
              {" "}
              på <a href={`mailto:${contact}`} className="underline underline-offset-2">{contact}</a>
            </>
          ) : null}
          . Du kan også kontakte {ORG.name}s databeskyttelsesrådgiver — {ORG.dpoHint}.
        </p>
      </Section>

      <Section title="Formål">
        <p>
          Bagscenen bruges til at planlægge studentermedhjælpere til arrangementer på {ORG.name}: hvem hjælper
          hvornår, hvad arrangementet kræver, og hvem man skal kontakte. Afdelingssekretærer bruger den også til at bestille
          computer og udstyr til nye medarbejdere og til at planlægge deres egne arrangementer.
        </p>
      </Section>

      <Section title="Studentermedhjælpere: hvad vi gemmer">
        <ul className="list-disc space-y-1 pl-5">
          <li>Fornavn, efternavn, {ORG.emailLabel} og telefonnummer</li>
          <li>
            Dine svar på arrangementer (hvilke vagter og tidsrum du tager, eller at du ikke kan), din korte begrundelse, hvis du søger om et
            eget tidsrum (kun koordinatorer kan se den), og de noter du selv skriver
          </li>
          <li>En log over handlinger i systemet (fx at du loggede ind eller tog en vagt)</li>
          <li>Din adgangskode — kun som et envejs-hash, som ingen kan læse</li>
        </ul>
        <p>
          Retsgrundlaget er databeskyttelsesforordningens art. 6, stk. 1, litra e (universitetets opgaver) og — når du er
          ansat som studentermedhjælper — litra b (ansættelsesforholdet). Behandlingen er ikke baseret på samtykke.
        </p>
      </Section>

      <Section title="Administratorer">
        <p>
          Laver en administrator en nøgle til pristjekket af webshoppen, gemmer vi nøglen som hash, og hvornår den er lavet og
          sidst brugt. Pristjekket læser priserne med administratorens eget login; Bagscenen gemmer aldrig login til webshoppen.
          En nøgle slettes {r.helperKeyDays === 365 ? "12 måneder" : `${r.helperKeyDays} dage`} efter, at den er tilbagekaldt
          eller sidst brugt, og når kontoen slettes.
        </p>
      </Section>

      <Section title="Afdelingssekretærer">
        <p>
          Som sekretær gemmer vi det samme om dig som om medhjælpere: navn, {ORG.emailLabel}, telefonnummer, en log over dine
          handlinger og din adgangskode som hash. Desuden står du som den, der har oprettet eller sidst rettet dine computerbestillinger og
          arrangementer.
        </p>
      </Section>

      <Section title="Nye medarbejdere (computerbestillinger)" id="nye-medarbejdere">
        <p>
          Når en sekretær bestiller computer og udstyr til dig som ny medarbejder, gemmer vi dit navn, dit {ORG.employeeIdLabel}, evt. din
          e-mail, dit institut eller din afdeling, din startdato, hvilket udstyr der bestilles, og sekretærernes kommentarer og noter.
          Oplysningerne kommer fra sekretæren, ikke fra dig. De bruges kun til at bestille og følge op på udstyret, og kun sekretærerne
          og administratorer kan se dem. Retsgrundlaget er art. 6, stk. 1, litra e.
        </p>
        <p>
          Bestilles der en MacBook, gemmer vi navnet på den afdelingsleder, der har godkendt den. Administratorer vedligeholder en liste
          over afdelingsledere (navn og evt. institut), som sekretærerne vælger fra.
        </p>
      </Section>

      <Section title="Arrangører" id="arrangoerer">
        <p>
          Når du bestiller hjælp eller står som kontaktperson på et arrangement, gemmer vi dit navn, din e-mail, dit
          telefonnummer og evt. institut samt det, du skriver om arrangementet. Det bruges kun til at planlægge
          arrangementet, og studentermedhjælperne på arrangementet kan se dine kontaktoplysninger, så de kan koordinere
          direkte med dig. Er sekretariatet også med på arrangementet, og har de koblet deres arrangement til teknikkens, kan
          sekretærerne læse det, du har skrevet om de tekniske krav, men ikke dine kontaktoplysninger. Retsgrundlaget er art. 6,
          stk. 1, litra e.
        </p>
        <p>
          Arrangerer sekretariatet dit arrangement (fx et ph.d.-forsvar eller en reception), gemmer sekretæren dit navn, din e-mail
          og dit telefonnummer, arrangementets titel, evt. tekst til skilte, en note om økonomi og en kommentar om arrangementet.
          Det kan kun ses af sekretærerne og administratorer — og af koordinatorerne, hvis sekretariatet har koblet arrangementet
          til teknikkens arrangement for samme lejlighed. Medhjælperne ser det ikke.
        </p>
        <p>
          Bands&apos; techriders (PDF) kan indeholde kontaktoplysninger. De kan kun hentes af koordinatorer og medhjælpere
          på arrangementet — aldrig via det offentlige QR-link til kanalplanen.
        </p>
      </Section>

      <Section title="Hvem kan se oplysningerne">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            Koordinatorer (admin og tovholdere) kan se teknikkens brugere og alle teknikkens arrangementer. Tovholdere ser ikke
            sekretærer eller computerbestillinger.
          </li>
          <li>Computerbestillinger kan ses af alle sekretærer (så en kollega kan tage over) og af administratorer.</li>
          <li>
            Sekretariatets arrangementer kan ses af alle sekretærer og af administratorer; er arrangementet koblet til teknik, også af
            koordinatorerne.
          </li>
          <li>
            Når de to arrangementer er koblet, ser sekretærerne et resumé af teknikkens arrangement: tid, lokale, de tekniske krav og
            arrangørens tekst til dem, de generelle noter og koordinatorernes noter med forfatterens navn — aldrig medhjælpere,
            vagter, telefonnumre eller kontaktpersoner. Begge sider ser fornavnet på den, der sidst har rettet sekretariatets
            arrangement.
          </li>
          <li>
            Medhjælpere, der er på samme arrangement, kan se hinandens navn, telefonnummer og tidsrum. Medhjælpere, der ikke
            selv er på, ser kun navne og tidsrum — ikke telefonnumre.
          </li>
          <li>
            Systemet drives hos databehandlere: Vercel Inc. (hosting) og Neon Inc. (database). Data opbevares i EU
            (Frankfurt). Leverandørerne er amerikanske og er omfattet af EU-U.S. Data Privacy Framework og EU&apos;s
            standardkontraktbestemmelser.
          </li>
        </ul>
        <p>Oplysningerne videregives ikke til andre og bruges ikke til markedsføring.</p>
      </Section>

      <Section title="Hvor længe gemmer vi dem">
        <ul className="list-disc space-y-1 pl-5">
          <li>Tilmeldinger, der ikke bliver godkendt, slettes efter {r.pendingSignupDays} dage.</li>
          <li>Deaktiverede konti anonymiseres efter {r.disabledUserDays} dage. Du kan selv slette din konto når som helst.</li>
          <li>
            Kontaktpersoner, noter, begrundelser for egne tidsrum, techriders og arrangørens fritekst (program, bands, lys, møbler og
            andet) på et arrangement slettes {r.eventPersonalDataDays} dage efter arrangementet. Selve arrangementet (teknik og vagter)
            bevares uden personoplysninger. På sekretariatets arrangementer slettes arrangørens navn, e-mail og telefon, teksten til
            skilte, kommentaren og noten om økonomi {r.eventPersonalDataDays} dage efter arrangementet, og titlen erstattes af
            arrangementets type (fx &quot;Ph.d.-forsvar&quot;).
          </li>
          <li>
            Bestillinger slettes efter {r.requestDays} dage — også dem, der er blevet til et arrangement (deres formulardata slettes
            allerede, når arrangementet oprettes).
          </li>
          <li>
            På en computerbestilling slettes den nye medarbejders oplysninger, kommentarerne, noterne og navnet på den godkendende
            afdelingsleder {r.orderPersonalDataDays} dage efter, at
            bestillingen er afsluttet (leveret, annulleret eller lukket automatisk); selve indkøbslisten bevares uden
            personoplysninger. En bestilling, der stadig er åben {r.staleOrderDays} dage efter startdatoen, lukkes automatisk.
            Kladder, der ikke er rørt i {r.staleOrderDays} dage, slettes.
          </li>
          <li>Afdelingsledere på listen til godkendelse af MacBooks gemmes, til en administrator fjerner dem.</li>
          <li>Loggen slettes efter {r.auditLogDays} dage.</li>
        </ul>
        <p>Oprydningen sker automatisk hver nat.</p>
      </Section>

      <Section title="Cookies og lokal lagring">
        <p>
          Bagscenen bruger kun én cookie, som er nødvendig for at holde dig logget ind. Dit valg af lyst/mørkt tema gemmes
          lokalt i din browser. Der er ingen statistik, reklame eller sporing.
        </p>
      </Section>

      <Section title="Dine rettigheder">
        <ul className="list-disc space-y-1 pl-5">
          <li>Indsigt og dataportabilitet: kontakt koordinatoren, så får du en kopi af alle dine oplysninger som en fil.</li>
          <li>Berigtigelse: du kan selv rette navn og telefonnummer under “Profil”.</li>
          <li>Sletning: du kan selv slette din konto under “Profil”.</li>
          <li>Du kan også bede om begrænsning af behandlingen eller gøre indsigelse.</li>
          <li>
            Du kan klage til Datatilsynet (
            <a href="https://www.datatilsynet.dk" className="underline underline-offset-2" rel="noopener noreferrer">
              datatilsynet.dk
            </a>
            ).
          </li>
        </ul>
      </Section>

      <Section title="Sikkerhed">
        <p>
          Adgang kræver login med {ORG.emailLabel} og godkendelse af en koordinator. Forbindelsen er krypteret, adgangskoder gemmes
          som hash, links udløber og kan kun bruges af den rette, og alle administrative handlinger logges.
        </p>
      </Section>

      <p>
        <Link href="/login" className="underline underline-offset-2">
          Tilbage
        </Link>
      </p>
    </article>
  );
}

function Section({ title, id, children }: { title: string; id?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="space-y-2">
      <h2 className="font-semibold">{title}</h2>
      {children}
    </section>
  );
}
