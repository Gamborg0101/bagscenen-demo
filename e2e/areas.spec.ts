// Teknik vs. administration: who reaches which page and which Server Action, ownership of computer
// orders, tampered saves, snapshots and retention. Server Actions are captured from a real click
// (and aborted), then replayed as another user, so the server is tested without the UI.
import { hash } from "@node-rs/argon2";
import { PrismaClient, type Role, type UserStatus } from "@prisma/client";
import { expect, test, type APIResponse, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { completeAnswers, emptyAnswers, type AnswersInput } from "../src/lib/orders/answers";
import { buildShoppingList } from "../src/lib/orders/shopping-list";
import { ORG } from "../src/lib/org";
import { addDays, toDateInput } from "../src/lib/datetime";
import { generateToken, hashToken } from "../src/lib/tokens";
import { ADMIN, BASE_URL, CRON_SECRET, E2E_DATABASE_URL, MAIL_DOMAIN } from "./env";

test.describe.configure({ mode: "serial" });

const db = new PrismaClient({ datasourceUrl: E2E_DATABASE_URL });
const PASSWORD = "grøn-cykel-i-regnen-4";
const mail = (who: string) => `e2e-areas-${who.toLowerCase()}@${MAIL_DOMAIN}`;
const ids = { users: [] as string[], teknikEvent: "", teknikDraft: "", secEvent: "", event: "", plan: "", request: "", orderA: "", orderASubmitted: "", orderB: "", invitation: "" };
const contexts: BrowserContext[] = [];

async function user(who: string, role: Role, status: UserStatus = "ACTIVE") {
  const u = await db.user.create({
    data: { firstName: "Areas", lastName: who, email: mail(who), phone: "11223344", passwordHash: await hash(PASSWORD), role, status },
  });
  ids.users.push(u.id);
  return u;
}

const desk: AnswersInput = { ...emptyAnswers, deskHasComputer: true, deskComputer: "PC_LAPTOP", deskMonitors: 0, deskDock: false, deskKbm: false, monitorsWanted: 1, kbm: "STANDARD" };

async function order(createdById: string, status: "DRAFT" | "SUBMITTED", name: string) {
  const catalog = await db.catalogItem.findMany();
  const answers = completeAnswers(desk).answers!;
  const list = buildShoppingList(answers, catalog);
  const o = await db.computerOrder.create({
    data: {
      status,
      createdById,
      employeeName: name,
      employeeId: ORG.employeeIdExample,
      department: "Institut for Prøver",
      startDate: new Date("2027-02-01T00:00:00Z"),
      comments: "<b>fed</b> <script>window.hacked=1</script>",
      answers,
      derived: list.derived,
      notes: list.notes,
      approvals: list.approvals,
      totalOre: list.totalOre,
      lines: { create: list.lines.map(({ available: _a, ...l }, sortKey) => ({ ...l, sortKey })) }, // eslint-disable-line @typescript-eslint/no-unused-vars
    },
  });
  return o.id;
}

// One session per user for the whole file: logins are rate limited per email (the other specs log in too).
const sessions = new Map<string, Page>();

async function login(browser: Browser, who: string): Promise<Page> {
  const cached = sessions.get(who);
  if (cached) return cached;
  const context = await browser.newContext();
  contexts.push(context);
  const page = await context.newPage();
  await page.goto("/login");
  await page.fill("#f-email", who === "admin" ? ADMIN.email : mail(who));
  await page.fill("#f-password", who === "admin" ? ADMIN.password : PASSWORD);
  await page.click("button[type=submit]");
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  sessions.set(who, page);
  return page;
}

type Captured = { url: string; headers: Record<string, string>; body: Buffer };

/** Records the Server Action request a click sends, and aborts it so nothing changes. */
async function capture(page: Page, trigger: () => Promise<unknown>): Promise<Captured> {
  let captured: Captured | undefined;
  await page.route("**/*", async (route) => {
    const req = route.request();
    if (req.method() === "POST" && req.headers()["next-action"]) {
      captured = { url: req.url(), headers: req.headers(), body: req.postDataBuffer() ?? Buffer.alloc(0) };
      await route.abort();
    } else await route.continue();
  });
  await trigger();
  await expect.poll(() => captured).toBeTruthy();
  await page.unroute("**/*");
  return captured!;
}

/** Sends a captured action as the user logged in on `page`, optionally with a changed body. */
function replay(page: Page, c: Captured, body: Buffer | string = c.body): Promise<APIResponse> {
  const keep = ["content-type", "next-action", "next-router-state-tree", "accept"];
  const headers = Object.fromEntries(Object.entries(c.headers).filter(([k]) => keep.includes(k)));
  return page.request.post(c.url, { headers: { ...headers, origin: BASE_URL }, data: body, maxRedirects: 0 });
}

test.beforeAll(async () => {
  const helper = await user("helper", "HELPER");
  await user("lead", "LEAD");
  const a = await user("secA", "ADMINISTRATION");
  const b = await user("secB", "ADMINISTRATION");
  await user("pending", "HELPER", "PENDING");
  await user("disabled", "ADMINISTRATION");
  // Their own helper and lead: the tests above move "helper" to administration.
  await user("evHelper", "HELPER");
  await user("evLead", "LEAD");

  const start = new Date(Date.now() + 10 * 86_400_000);
  const event = await db.event.create({
    data: {
      refYear: 2099,
      refNumber: 1,
      title: "Areas-prøve",
      startsAt: start,
      endsAt: new Date(+start + 3 * 3600_000),
      status: "PUBLISHED",
      shifts: { create: [{ kind: "AFVIKLING", startsAt: start, endsAt: new Date(+start + 3 * 3600_000), helpersNeeded: 2 }] },
      channelPlans: { create: [{ kind: "EVENT", name: "Arrangementet" }] },
    },
    include: { channelPlans: true },
  });
  ids.event = event.id;
  ids.plan = event.channelPlans[0].id;
  ids.invitation = (await db.invitation.create({ data: { eventId: event.id, userId: helper.id } })).id;
  ids.request = (await db.eventRequest.create({ data: { tokenHash: `areas-${Date.now()}`, label: "Areas", expiresAt: start } })).id;
  ids.orderA = await order(a.id, "DRAFT", "Ny Medarbejder A");
  ids.orderASubmitted = await order(a.id, "SUBMITTED", "Ny Medarbejder A2");
  ids.orderB = await order(b.id, "DRAFT", "Ny Medarbejder B");
});

test.afterAll(async () => {
  for (const c of contexts) await c.close();
  await db.event.deleteMany({ where: { id: { in: [ids.event, ids.teknikEvent, ids.teknikDraft].filter(Boolean) } } });
  await db.eventRequest.deleteMany({ where: { id: ids.request } });
  await db.computerOrder.deleteMany({ where: { createdById: { in: ids.users } } });
  await db.secretaryEvent.deleteMany({ where: { createdById: { in: ids.users } } });
  await db.user.deleteMany({ where: { id: { in: ids.users } } });
  await db.$disconnect();
});

const teknikPages = () => [
  "/admin/arrangementer",
  "/admin/arrangementer/ny",
  `/admin/arrangementer/${ids.event}`,
  `/admin/arrangementer/${ids.event}/rediger`,
  "/admin/bestillinger",
  `/admin/bestillinger/${ids.request}`,
  "/admin/brugere",
  "/admin/log",
  `/arrangementer/${ids.event}`,
  `/arrangementer/${ids.event}/kalender`,
  `/arrangementer/${ids.event}/kanalplan/${ids.plan}`,
  `/arrangementer/${ids.event}/kanalplan/${ids.plan}/rediger`,
  `/arrangementer/${ids.event}/kanalplan/${ids.plan}/techrider`,
];
const administrationPages = () => [
  "/administration/bestillinger",
  "/administration/bestillinger/ny",
  `/administration/bestillinger/${ids.orderA}`,
  `/administration/bestillinger/${ids.orderA}/rediger`,
  "/administration/arrangementer",
  "/administration/arrangementer/ny",
];

async function outcome(page: Page, path: string): Promise<string> {
  const res = await page.request.get(path, { maxRedirects: 0 });
  const to = res.headers()["location"];
  return to ? `${res.status()} → ${new URL(to, BASE_URL).pathname}` : String(res.status());
}

test("each role reaches only its own area", async ({ browser }, info) => {
  const pages = { helper: await login(browser, "helper"), lead: await login(browser, "lead"), secA: await login(browser, "secA"), admin: await login(browser, "admin") };
  const pendingPage = await login(browser, "pending");
  const disabledPage = await login(browser, "disabled");
  await db.user.update({ where: { email: mail("disabled") }, data: { status: "DISABLED" } });
  const all = { ...pages, pending: pendingPage, disabled: disabledPage };

  const rows: string[] = ["| page | " + Object.keys(all).join(" | ") + " |", "|---|" + Object.keys(all).map(() => "---|").join("")];
  const results: Record<string, Record<string, string>> = {};
  for (const path of ["/", "/profil", ...teknikPages(), ...administrationPages()]) {
    results[path] = {};
    for (const [who, page] of Object.entries(all)) results[path][who] = await outcome(page, path);
    rows.push(`| ${path.replace(ids.event, ":event").replace(ids.plan, ":plan").replace(ids.request, ":request").replace(ids.orderA, ":order")} | ${Object.values(results[path]).join(" | ")} |`);
  }
  await info.attach("access-table.md", { body: rows.join("\n"), contentType: "text/markdown" });
  console.log(rows.join("\n"));

  for (const path of teknikPages()) expect(results[path].secA, `secretary on ${path}`).toBe("404");
  for (const path of administrationPages()) {
    expect(results[path].helper, `helper on ${path}`).toBe("404");
    expect(results[path].lead, `lead on ${path}`).toBe("404");
    expect(results[path].admin, `admin on ${path}`).toBe("200");
  }
  // (The techrider route is a 404 for everyone here: the plan has no techrider.)
  for (const path of teknikPages().filter((p) => !p.endsWith("/techrider"))) {
    expect(results[path].admin, `admin on ${path}`).not.toMatch(/^404|login|afventer/);
  }
  expect(results["/"].secA).toBe("307 → /administration/bestillinger");
  for (const path of ["/", "/profil", ...teknikPages(), ...administrationPages()]) {
    if (!path.endsWith("/techrider")) expect(results[path].pending, `pending on ${path}`).toBe("307 → /afventer");
    expect(results[path].disabled, `disabled on ${path}`).toMatch(path.endsWith("/techrider") ? /^404$/ : /→ \/login$/);
  }
});

test("teknik Server Actions refuse a secretary", async ({ browser }) => {
  const admin = await login(browser, "admin");
  await admin.goto(`/admin/arrangementer/${ids.event}`);
  const remove = await capture(admin, () => admin.locator("form", { has: admin.locator(`input[value="${ids.invitation}"]`) }).getByRole("button", { name: "Fjern" }).click());

  const helper = await login(browser, "helper");
  await helper.goto(`/arrangementer/${ids.event}`);
  const respond = await capture(helper, () => helper.getByRole("button", { name: "Kan ikke deltage" }).click());

  const secA = await login(browser, "secA");
  expect((await replay(secA, remove)).ok()).toBe(false);
  expect(await db.invitation.findUnique({ where: { id: ids.invitation } })).not.toBeNull();
  await replay(secA, respond);
  expect(await db.invitation.count({ where: { eventId: ids.event, user: { email: mail("secA") } } })).toBe(0);

  // Control: the same requests work for the people they belong to, so the refusals above are real.
  await replay(helper, respond);
  expect((await db.invitation.findUnique({ where: { id: ids.invitation } }))!.status).toBe("DECLINED");
  await replay(admin, remove);
  expect(await db.invitation.findUnique({ where: { id: ids.invitation } })).toBeNull();
});

test("order Server Actions refuse teknik users and non-drafts; secretaries share orders", async ({ browser }) => {
  const secA = await login(browser, "secA");
  await secA.goto("/administration/bestillinger");
  const row = secA.locator("li", { hasText: "Ny Medarbejder A2" });
  await row.getByRole("button", { name: "Bestil", exact: true }).click();
  const status = await capture(secA, () => row.getByRole("button", { name: "Ja, bestil" }).click());
  await secA.goto(`/administration/bestillinger/${ids.orderA}/rediger`);
  const save = await capture(secA, () => secA.getByRole("button", { name: "Gem bestilling" }).click());
  const saveAs = (orderId: string, edit: (input: Record<string, unknown>) => void = () => {}) => {
    const [, input] = JSON.parse(save.body.toString()) as [string, Record<string, unknown>];
    edit(input);
    return JSON.stringify([orderId, input]);
  };
  const rename = (input: Record<string, unknown>) => (input.employeeName = "Overskrevet");

  for (const who of ["helper", "lead"]) {
    const page = await login(browser, who);
    expect((await replay(page, status)).ok(), `${who} status`).toBe(false);
    await replay(page, save, saveAs(ids.orderA, rename));
  }
  expect((await db.computerOrder.findUnique({ where: { id: ids.orderASubmitted } }))!.status).toBe("SUBMITTED");
  expect((await db.computerOrder.findUnique({ where: { id: ids.orderA } }))!.employeeName).toBe("Ny Medarbejder A");

  // Secretary B on A's order: secretaries share the orders, so a colleague can take over; the log says who.
  const secB = await login(browser, "secB");
  expect(await outcome(secB, `/administration/bestillinger/${ids.orderA}`)).toBe("200");
  expect(await outcome(secB, `/administration/bestillinger/${ids.orderA}/rediger`)).toBe("200");
  await replay(secB, save, saveAs(ids.orderA, rename));
  expect((await db.computerOrder.findUnique({ where: { id: ids.orderA } }))!.employeeName).toBe("Overskrevet");
  const secBUser = await db.user.findUniqueOrThrow({ where: { email: mail("secB") } });
  expect(await db.auditLog.count({ where: { actorId: secBUser.id, action: "order.update", entityId: ids.orderA } })).toBe(1);
  await db.computerOrder.update({ where: { id: ids.orderA }, data: { employeeName: "Ny Medarbejder A" } });

  // A's own order that is no longer a draft: no edit page, and a crafted save is refused.
  expect(await outcome(secA, `/administration/bestillinger/${ids.orderASubmitted}/rediger`)).toBe("404");
  const crafted = await replay(secA, save, saveAs(ids.orderASubmitted, rename));
  expect(await crafted.text()).toContain("kan ikke længere rettes");
  expect((await db.computerOrder.findUnique({ where: { id: ids.orderASubmitted } }))!.employeeName).toBe("Ny Medarbejder A2");

  // Tampered input: lines and prices from the browser are ignored; bad answers and long strings are refused in Danish.
  const tampered = await replay(secA, save, saveAs(ids.orderA, (input) => {
    input.lines = [{ code: "PC_PERF16", quantity: 99, unitPriceOre: 1 }];
    input.totalOre = 1;
  }));
  expect(tampered.ok()).toBe(true);
  const saved = await db.computerOrder.findUnique({ where: { id: ids.orderA }, include: { lines: true } });
  // (No size chosen: the recommended 27".)
  expect(saved!.lines.map((l) => [l.code, l.quantity])).toEqual([["MON_27", 1], ["KBM_STD_PC", 1]]);
  expect(saved!.totalOre).toBe(137_900 + 32_400);

  const before = await db.computerOrder.findUnique({ where: { id: ids.orderA }, select: { updatedAt: true } });
  for (const edit of [
    (i: Record<string, unknown>) => ((i.answers as Record<string, unknown>).pcModel = "HACK_9000"),
    (i: Record<string, unknown>) => ((i.answers as Record<string, unknown>).monitorsWanted = 99),
    (i: Record<string, unknown>) => (i.employeeName = "x".repeat(10_000)),
    (i: Record<string, unknown>) => (i.comments = "x".repeat(10_000)),
    (i: Record<string, unknown>) => (i.employeeId = "robert'); drop table"),
  ]) {
    const res = await replay(secA, save, saveAs(ids.orderA, edit));
    expect(await res.text()).toMatch(/Nogle felter skal rettes|Højst|gyldigt/);
  }
  expect((await db.computerOrder.findUnique({ where: { id: ids.orderA }, select: { updatedAt: true } }))!.updatedAt).toEqual(before!.updatedAt);
});

test("a LEAD can't approve into administration or change anyone's area", async ({ browser }) => {
  const admin = await login(browser, "admin");
  await admin.goto("/admin/brugere");
  const pendingRow = admin.locator("li", { hasText: mail("pending") });
  await pendingRow.getByLabel("Område").selectOption("administration");
  const approve = await capture(admin, () => pendingRow.getByRole("button", { name: "Godkend" }).click());
  await admin.reload(); // the captured request was aborted, which leaves the page in an error state
  const helperRow = admin.locator("li", { hasText: mail("helper") });
  // A move to another area asks first; nothing is sent until "Ja, flyt".
  await helperRow.getByLabel("Rolle").selectOption("ADMINISTRATION");
  await expect(helperRow.getByRole("alert")).toContainText("Flyt brugeren til administration?");
  await helperRow.getByRole("button", { name: "Fortryd" }).click();
  await expect(helperRow.getByLabel("Rolle")).toHaveValue("HELPER");
  await helperRow.getByLabel("Rolle").selectOption("ADMINISTRATION");
  const role = await capture(admin, () => helperRow.getByRole("button", { name: "Ja, flyt" }).click());

  const lead = await login(browser, "lead");
  await lead.goto("/admin/brugere");
  await expect(lead.getByText("Afventer godkendelse")).toHaveCount(0);
  await expect(lead.getByText(mail("secA"))).toHaveCount(0);
  await replay(lead, approve);
  await replay(lead, role);
  expect(await db.user.findUnique({ where: { email: mail("pending") }, select: { status: true, role: true } })).toEqual({ status: "PENDING", role: "HELPER" });
  expect((await db.user.findUnique({ where: { email: mail("helper") } }))!.role).toBe("HELPER");

  // ADMIN may, but not while the helper is on an upcoming event.
  const helperId = (await db.user.findUnique({ where: { email: mail("helper") } }))!.id;
  const onEvent = await db.invitation.create({ data: { eventId: ids.event, userId: helperId, status: "ACCEPTED" } });
  await replay(admin, role);
  expect((await db.user.findUnique({ where: { email: mail("helper") } }))!.role).toBe("HELPER");
  // A declined answer doesn't block the move, but it goes with it, and so do old reset links.
  await db.invitation.update({ where: { id: onEvent.id }, data: { status: "DECLINED" } });
  const link = await db.passwordResetToken.create({ data: { userId: helperId, tokenHash: `areas-reset-${Date.now()}`, expiresAt: new Date(Date.now() + 86_400_000) } });
  await replay(admin, role);
  expect(await db.invitation.findUnique({ where: { id: onEvent.id } })).toBeNull();
  expect((await db.passwordResetToken.findUnique({ where: { id: link.id } }))!.usedAt).not.toBeNull();
  // ... and the move ends the sessions the account had as a helper.
  expect(await outcome(await login(browser, "helper"), "/profil")).toBe("307 → /login");
  expect((await db.user.findUnique({ where: { email: mail("helper") } }))!.role).toBe("ADMINISTRATION");
  await replay(admin, approve);
  expect(await db.user.findUnique({ where: { email: mail("pending") }, select: { status: true, role: true } })).toEqual({ status: "ACTIVE", role: "ADMINISTRATION" });
});

test("saved orders keep their prices, and comments are shown as text", async ({ browser }) => {
  const secA = await login(browser, "secA");
  // Order A holds a 27" monitor and a keyboard (1.379 + 324 kr.) since the save test above.
  await db.catalogItem.update({ where: { code: "MON_27" }, data: { unitPriceOre: 999_900 } });
  try {
    await secA.goto(`/administration/bestillinger/${ids.orderA}`);
    await expect(secA.getByText("1.703 kr.").first()).toBeVisible();
    await expect(secA.getByText("<b>fed</b> <script>window.hacked=1</script>")).toBeVisible();
    expect(await secA.evaluate(() => (window as unknown as { hacked?: number }).hacked)).toBeUndefined();
  } finally {
    await db.catalogItem.update({ where: { code: "MON_27" }, data: { unitPriceOre: 137_900 } });
  }
});

test("retention closes stale orders, deletes stale drafts and clears details after closing", async ({ request }) => {
  const days = (n: number) => new Date(Date.now() - n * 86_400_000);
  const secId = (await db.user.findUnique({ where: { email: mail("secA") } }))!.id;
  const closed = await order(secId, "SUBMITTED", "Leveret For Længe Siden");
  await db.computerOrder.update({ where: { id: closed }, data: { status: "DELIVERED", closedAt: days(91) } });
  const recent = await order(secId, "SUBMITTED", "Leveret For Nylig");
  await db.computerOrder.update({ where: { id: recent }, data: { status: "DELIVERED", closedAt: days(10) } });
  const staleDraft = await order(secId, "DRAFT", "Glemt Kladde");
  await db.$executeRaw`UPDATE "ComputerOrder" SET "updatedAt" = ${days(61)} WHERE id = ${staleDraft}`;
  const freshDraft = await order(secId, "DRAFT", "Ny Kladde");
  await db.$executeRaw`UPDATE "ComputerOrder" SET "updatedAt" = ${days(59)} WHERE id = ${freshDraft}`;
  const staleOpen = await order(secId, "SUBMITTED", "Aldrig Afsluttet");
  await db.computerOrder.update({ where: { id: staleOpen }, data: { status: "ORDERED", startDate: days(61) } });
  const startedRecently = await order(secId, "SUBMITTED", "Startede For Nylig");
  await db.computerOrder.update({ where: { id: startedRecently }, data: { startDate: days(59) } });
  const linesBefore = await db.computerOrderLine.count({ where: { orderId: closed } });
  const oldSecEvent = await db.secretaryEvent.create({
    data: {
      title: "Ph.d.-forsvar: Gammel Kandidat",
      kind: "PHD_FORSVAR",
      startsAt: days(400),
      organiserName: "Gammel Arrangør",
      organiserEmail: "gammel@example.com",
      organiserPhone: "12345678",
      funding: "EKSTERN",
      fundingNote: "Bevilling fra Gammel Kandidat",
      signs: "Gammel skilt",
      comment: "Gammel kommentar",
      guests: 30,
      createdById: secId,
    },
  });

  const res = await request.get("/api/cron/retention", { headers: { authorization: `Bearer ${CRON_SECRET}` } });
  expect(res.ok()).toBe(true);

  const after = await db.computerOrder.findUnique({ where: { id: closed }, include: { lines: true } });
  expect(after).toMatchObject({ employeeName: null, employeeId: null, employeeEmail: null, department: null, startDate: null, comments: null, status: "DELIVERED" });
  expect(after!.anonymizedAt).not.toBeNull();
  expect(after!.lines).toHaveLength(linesBefore);
  expect(after!.totalOre).toBeGreaterThan(0);
  expect((await db.computerOrder.findUnique({ where: { id: recent } }))!.employeeName).toBe("Leveret For Nylig");
  expect(await db.computerOrder.findUnique({ where: { id: staleDraft } })).toBeNull();
  expect(await db.computerOrder.findUnique({ where: { id: freshDraft } })).not.toBeNull();
  // Still open 60 days after the start: closed now, details kept until 90 days after closing.
  const closedNow = (await db.computerOrder.findUnique({ where: { id: staleOpen } }))!;
  expect(closedNow).toMatchObject({ status: "CLOSED", employeeName: "Aldrig Afsluttet", anonymizedAt: null });
  expect(closedNow.closedAt).not.toBeNull();
  expect((await db.computerOrder.findUnique({ where: { id: startedRecently } }))!.status).toBe("SUBMITTED");
  // A secretary event a year past: the title becomes the kind's label; who and what goes, the numbers stay.
  expect(await db.secretaryEvent.findUniqueOrThrow({ where: { id: oldSecEvent.id } })).toMatchObject({
    title: "Ph.d.-forsvar",
    organiserName: null,
    organiserEmail: null,
    organiserPhone: null,
    fundingNote: null,
    signs: null,
    comment: null,
    funding: "EKSTERN",
    guests: 30,
    anonymizedAt: expect.any(Date),
  });
});

test("a half-answered draft can be saved, but is only marked ready once complete", async ({ browser }) => {
  const secA = await login(browser, "secA");
  // A real "Klar til bestilling" request (for a complete draft), to replay against the half-answered one.
  await secA.goto("/administration/bestillinger");
  const ready = await capture(secA, () => secA.locator("li", { hasText: "Ny Medarbejder A" }).filter({ hasNotText: "A2" }).getByRole("button", { name: "Klar til bestilling" }).click());
  await secA.reload(); // the captured request was aborted

  await secA.goto("/administration/bestillinger/ny");
  await secA.fill("#employeeName", "Halv Kladde");
  await secA.getByRole("button", { name: "Gem kladde" }).click();
  await secA.waitForURL(/\/administration\/bestillinger\/c[a-z0-9]+$/);
  const draftId = secA.url().split("/").pop()!;
  await expect(secA.getByRole("button", { name: "Klar til bestilling" })).toHaveCount(0);
  expect(await db.computerOrderLine.count({ where: { orderId: draftId } })).toBe(0);

  // The server refuses too, not just the page.
  await replay(secA, ready, ready.body.toString().replaceAll(ids.orderA, draftId));
  expect((await db.computerOrder.findUnique({ where: { id: draftId } }))!.status).toBe("DRAFT");

  await secA.getByRole("link", { name: "Redigér" }).first().click();
  await expect(secA.locator("#employeeName")).toHaveValue("Halv Kladde");
  const group = (name: string) => secA.getByRole("radiogroup", { name, exact: true });
  await group("Er der en computer ved det skrivebord, medarbejderen skal bruge?").getByRole("radio", { name: "Ja" }).click();
  await group("Hvilken computer står der? Der bestilles ingen ny.").getByRole("radio").first().click();
  await group("Skærme").getByRole("radio", { name: "1" }).click();
  await group("Dockingstation").getByRole("radio", { name: "Nej" }).click();
  await group("Tastatur og mus").getByRole("radio", { name: "Ja" }).click();
  await group("Hvor mange skærme skal der være i alt, også dem der står der i forvejen?").getByRole("radio", { name: "1" }).click();
  await secA.fill("#employeeId", ORG.employeeIdExample);
  await secA.fill("#department", "Institut for Prøver");
  await secA.fill("#startDate", "01/02/2027");
  await secA.getByRole("button", { name: "Gem bestilling" }).click();
  await secA.waitForURL(`**/administration/bestillinger/${draftId}`);
  await secA.getByRole("button", { name: "Klar til bestilling" }).click();
  await expect.poll(async () => (await db.computerOrder.findUnique({ where: { id: draftId } }))!.status).toBe("SUBMITTED");
});

test("a secretary can answer with the keyboard, sees errors at the field, and confirms a cancel", async ({ browser }) => {
  const secA = await login(browser, "secA");
  await secA.goto("/administration/bestillinger/ny");
  const group = (name: string) => secA.getByRole("radiogroup", { name, exact: true });

  // Each group is named by its visible question; one tab stop; arrow keys move the choice.
  const desk = group("Er der en computer ved det skrivebord, medarbejderen skal bruge?");
  await desk.getByRole("radio", { name: "Ja" }).focus();
  await secA.keyboard.press("ArrowRight");
  await expect(desk.getByRole("radio", { name: "Nej" })).toHaveAttribute("aria-checked", "true");
  await expect(desk.getByRole("radio", { name: "Nej" })).toBeFocused();
  await expect(desk.locator("[tabindex='0']")).toHaveCount(1);
  await secA.keyboard.press("ArrowLeft");
  await expect(desk.getByRole("radio", { name: "Ja" })).toHaveAttribute("aria-checked", "true");

  await group("Hvilken computer står der? Der bestilles ingen ny.").getByRole("radio").first().click();
  await group("Skærme").getByRole("radio", { name: "0" }).click();
  await group("Dockingstation").getByRole("radio", { name: "Nej" }).click();
  await group("Tastatur og mus").getByRole("radio", { name: "Ja" }).click();
  await group("Hvor mange skærme skal der være i alt, også dem der står der i forvejen?").getByRole("radio", { name: "1" }).click();

  await secA.fill("#employeeName", "Tastatur Prøve");
  await secA.fill("#employeeId", "forkert");
  await secA.fill("#department", "Institut for Prøver");
  await secA.fill("#startDate", "01/02/2027");
  await secA.getByRole("button", { name: "Gem bestilling" }).click();

  const id = secA.locator("#employeeId");
  await expect(id).toHaveAttribute("aria-invalid", "true");
  await expect(id).toBeFocused();
  await expect(secA.locator("#employeeId-error")).toContainText(ORG.employeeIdLabel);

  await secA.fill("#employeeId", ORG.employeeIdExample);
  await secA.getByRole("button", { name: "Gem bestilling" }).click();
  await secA.waitForURL(/\/administration\/bestillinger\/c[a-z0-9]+$/);
  const orderId = secA.url().split("/").pop()!;

  // The confirm step takes focus on the safe choice, and Escape gives it back to "Annullér".
  await secA.getByRole("button", { name: "Annullér" }).click();
  await expect(secA.getByRole("alert").filter({ hasText: "Det kan ikke fortrydes." })).toBeVisible();
  await expect(secA.getByRole("button", { name: "Behold den" })).toBeFocused();
  await secA.keyboard.press("Escape");
  await expect(secA.getByRole("button", { name: "Annullér" })).toBeFocused();
  expect((await db.computerOrder.findUnique({ where: { id: orderId } }))!.status).toBe("DRAFT");
  await secA.getByRole("button", { name: "Annullér" }).click();
  await secA.getByRole("button", { name: "Ja, annullér" }).click();
  await expect.poll(async () => (await db.computerOrder.findUnique({ where: { id: orderId } }))!.status).toBe("CANCELLED");
});

test("'Ret bestillingen' opens the order for editing, and says how to undo it", async ({ browser }) => {
  const secA = await login(browser, "secA");
  const status = async () => (await db.computerOrder.findUnique({ where: { id: ids.orderASubmitted } }))!.status;
  await secA.goto(`/administration/bestillinger/${ids.orderASubmitted}`);
  await secA.getByRole("button", { name: "Ret bestillingen" }).click();
  await secA.waitForURL(`**/administration/bestillinger/${ids.orderASubmitted}/rediger?fra=klar`);
  expect(await status()).toBe("DRAFT");
  await expect(secA.getByText("sat tilbage til kladde")).toBeVisible();

  await secA.getByRole("button", { name: /^Fortryd/ }).click();
  await secA.waitForURL(`**/administration/bestillinger/${ids.orderASubmitted}`);
  expect(await status()).toBe("SUBMITTED");
});

test("cancelling a published event asks first, so a stray arrow key can't do it", async ({ browser }) => {
  const admin = await login(browser, "admin");
  await admin.goto(`/admin/arrangementer/${ids.event}/rediger`);
  const status = admin.getByRole("radiogroup", { name: "Status" });
  await status.getByRole("radio", { name: "Klar" }).focus();
  await admin.keyboard.press("ArrowRight");
  await expect(status.getByRole("radio", { name: "Aflyst" })).toHaveAttribute("aria-checked", "true");
  await admin.getByRole("button", { name: "Gem", exact: true }).click();
  await expect(admin.getByRole("alert").filter({ hasText: "Aflys arrangementet?" })).toBeVisible();
  await expect(admin.getByRole("button", { name: "Tilbage" })).toBeFocused();
  // Enter in a text field while asking doesn't count as "Ja, aflys".
  await admin.getByRole("textbox").first().press("Enter");
  await expect(admin.getByRole("alert").filter({ hasText: "Aflys arrangementet?" })).toBeVisible();
  // "Tilbage" leaves the question (it used to submit again and bring it straight back).
  await admin.getByRole("button", { name: "Tilbage" }).press("Enter");
  await expect(status).toBeVisible();
  await expect(admin.getByRole("button", { name: "Gem", exact: true })).toBeFocused();
  expect((await db.event.findUnique({ where: { id: ids.event } }))!.status).toBe("PUBLISHED");

  // Escape backs out too.
  await admin.getByRole("button", { name: "Gem", exact: true }).click();
  await admin.keyboard.press("Escape");
  await expect(status).toBeVisible();

  // Control: the confirm button does cancel it (this is the last test using the event).
  await admin.getByRole("button", { name: "Gem", exact: true }).click();
  await admin.getByRole("button", { name: "Ja, aflys" }).click();
  await expect.poll(async () => (await db.event.findUnique({ where: { id: ids.event } }))!.status).toBe("CANCELLED");
});

test("only ADMIN keeps catalog prices; saving counts as checked, and orders keep their price", async ({ browser }) => {
  // ("helper" was moved to administration by an earlier test.)
  for (const who of ["lead", "secA"]) expect(await outcome(await login(browser, who), "/administration/katalog"), who).toBe("404");
  const admin = await login(browser, "admin");
  await admin.goto("/administration/katalog");
  const before = (await db.catalogItem.findUnique({ where: { code: "MON_24" } }))!;
  const field = admin.getByLabel("Pris for MON_24 i kr. ekskl. moms");
  try {
    await field.fill("abc");
    await field.press("Enter");
    await expect(admin.getByRole("alert").filter({ hasText: "Skriv prisen i kroner" })).toBeVisible();
    await field.fill("1.099,50");
    await field.press("Enter");
    await expect.poll(async () => (await db.catalogItem.findUnique({ where: { code: "MON_24" } }))!.unitPriceOre).toBe(109_950);
    expect((await db.catalogItem.findUnique({ where: { code: "MON_24" } }))!.priceCheckedAt).not.toBeNull();
  } finally {
    await db.catalogItem.update({ where: { code: "MON_24" }, data: { unitPriceOre: before.unitPriceOre, priceCheckedAt: before.priceCheckedAt } });
  }
});

test("server errors reach ADMIN: a count on Admin, the code on the log page, and they can be marked seen", async ({ browser }) => {
  const error = await db.errorEvent.create({ data: { digest: `e2e-${Date.now()}`, kind: "action", path: "/administration/bestillinger", name: "Error", message: "Boom" } });
  try {
    const admin = await login(browser, "admin");
    await admin.goto("/admin/arrangementer");
    const log = admin.getByRole("navigation", { name: "Område" }).first().getByRole("link", { name: /^Admin\b(?!istration)/ });
    await expect(log).toContainText("nye fejl");
    await admin.goto("/admin/log");
    await expect(admin.getByText(`fejlkode ${error.digest}`)).toBeVisible();
    await admin.getByRole("button", { name: "Markér alle som set" }).click();
    await expect.poll(async () => (await db.errorEvent.findUnique({ where: { id: error.id } }))!.seenAt).not.toBeNull();
    await admin.goto("/admin/arrangementer");
    await expect(log).not.toContainText("nye fejl");
    // Secretaries and helpers never see it.
    expect(await outcome(await login(browser, "secA"), "/admin/log")).toBe("404");
  } finally {
    await db.errorEvent.deleteMany({ where: { id: error.id } });
  }
});

test("an order downloads as a PDF for the people who may see it", async ({ browser }) => {
  const secA = await login(browser, "secA");
  const res = await secA.request.get(`/administration/bestillinger/${ids.orderA}/pdf`);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("application/pdf");
  expect(res.headers()["content-disposition"]).toContain("attachment");
  expect(res.headers()["cache-control"]).toContain("no-store");
  const body = await res.body();
  expect(body.subarray(0, 5).toString()).toBe("%PDF-");
  expect(body.toString("latin1")).toContain("Ny Medarbejder A");
  // For ordering: no reasons ("Tastatur og mus (dansk).") in the PDF; they stay on screen.
  expect(body.toString("latin1")).not.toContain("Tastatur og mus (dansk)");
  // Every secretary may see it (shared orders); a lead gets the same 404 as for an unknown order.
  expect((await (await login(browser, "secB")).request.get(`/administration/bestillinger/${ids.orderA}/pdf`)).status()).toBe(200);
  expect((await (await login(browser, "lead")).request.get(`/administration/bestillinger/${ids.orderA}/pdf`)).status()).toBe(404);
  expect((await secA.request.get("/administration/bestillinger/cabc123def456ghi789jkl0mn/pdf")).status()).toBe(404);
});

test("secretaries keep notes on an order; authors delete their own", async ({ browser }) => {
  const secA = await login(browser, "secA");
  await secA.goto(`/administration/bestillinger/${ids.orderA}`);
  await secA.getByRole("textbox", { name: "Ny note" }).fill("Bestilt i webshoppen, skærmen er i restordre");
  await secA.getByRole("button", { name: "Tilføj note" }).click();
  await expect(secA.getByText("Bestilt i webshoppen, skærmen er i restordre")).toBeVisible();

  // A colleague sees it, but can't delete it.
  const secB = await login(browser, "secB");
  await secB.goto(`/administration/bestillinger/${ids.orderA}`);
  await expect(secB.getByText("Bestilt i webshoppen, skærmen er i restordre")).toBeVisible();
  await expect(secB.getByRole("button", { name: "Slet" })).toHaveCount(0);

  await secA.getByRole("button", { name: "Slet" }).click();
  await expect(secA.getByText("Bestilt i webshoppen, skærmen er i restordre")).toHaveCount(0);
  expect(await db.computerOrderNote.count({ where: { orderId: ids.orderA } })).toBe(0);
});

test("'Bestil' asks first; then the guided list links each line to the shop and keeps the basket ticks", async ({ browser }) => {
  const a = await db.user.findUniqueOrThrow({ where: { email: mail("secA") } });
  const orderId = await order(a.id, "SUBMITTED", "Kurv Prøve");
  const status = async () => (await db.computerOrder.findUniqueOrThrow({ where: { id: orderId } })).status;
  const secA = await login(browser, "secA");
  await secA.goto(`/administration/bestillinger/${orderId}`);

  // The first press only asks; "Fortryd" (and Escape) go back without a change.
  const bestil = secA.getByRole("button", { name: "Bestil", exact: true });
  await bestil.click();
  await expect(secA.getByText("Du sætter gang i bestillingen nu. Er du sikker?")).toBeVisible();
  await expect(secA.getByRole("button", { name: "Fortryd" })).toBeFocused();
  expect(await status()).toBe("SUBMITTED");
  await secA.getByRole("button", { name: "Fortryd" }).click();
  await expect(bestil).toBeFocused();
  await bestil.click();
  await secA.keyboard.press("Escape");
  await expect(bestil).toBeFocused();
  expect(await status()).toBe("SUBMITTED");
  await expect(secA.getByRole("heading", { name: "Bestil i webshoppen" })).toHaveCount(0);

  await bestil.click();
  await secA.getByRole("button", { name: "Ja, bestil" }).click();
  await expect.poll(status).toBe("ORDERED");
  await expect(secA.getByRole("button", { name: "Markér som leveret" })).toBeVisible();
  await expect(secA.getByText("Du sætter gang i bestillingen nu. Er du sikker?")).toHaveCount(0);

  // A line whose product has a page in the shop links straight to it.
  const lines = await db.computerOrderLine.findMany({ where: { orderId }, orderBy: { sortKey: "asc" } });
  const paths = await db.catalogItem.findMany({ where: { code: { in: lines.map((l) => l.code) }, webshopPath: { not: null } } });
  const line = lines.find((l) => paths.some((p) => p.code === l.code))!;
  const path = paths.find((p) => p.code === line.code)!.webshopPath!;
  const guided = secA.locator("section", { has: secA.getByRole("heading", { name: "Bestil i webshoppen" }) });
  await expect(guided).toBeVisible();
  await expect(guided.getByText(`0 af ${lines.length} lagt i kurven`)).toBeVisible();
  const item = guided.locator("li", { hasText: line.webshopName });
  await expect(item.getByText(`Antal: ${line.quantity}`)).toBeVisible();
  await expect(item.getByRole("link", { name: "Åbn i webshoppen" })).toHaveAttribute("href", `${ORG.itShopUrl}${path}`);
  await expect(item.getByRole("link", { name: "Åbn i webshoppen" })).toHaveAttribute("target", "_blank");

  // The tick is saved, survives a reload, and a colleague sees it.
  await item.getByLabel("Lagt i kurv").check();
  await expect.poll(async () => (await db.computerOrderLine.findUniqueOrThrow({ where: { id: line.id } })).shopCheckedAt).not.toBeNull();
  await secA.reload();
  await expect(item.getByLabel("Lagt i kurv")).toBeChecked();
  await expect(guided.getByText(`1 af ${lines.length} lagt i kurven`)).toBeVisible();
  const secB = await login(browser, "secB");
  await secB.goto(`/administration/bestillinger/${orderId}`);
  await expect(secB.locator("li", { hasText: line.webshopName }).getByLabel("Lagt i kurv")).toBeChecked();

  // The same request from a helper or a lead is refused, and changes nothing.
  const tick = await capture(secA, () => item.getByLabel("Lagt i kurv").uncheck());
  for (const who of ["helper", "lead"]) {
    const page = await login(browser, who);
    expect((await replay(page, tick)).ok(), who).toBe(false);
  }
  expect((await db.computerOrderLine.findUniqueOrThrow({ where: { id: line.id } })).shopCheckedAt).not.toBeNull();
  // Control: the secretary's own request does untick it.
  await replay(secA, tick);
  expect((await db.computerOrderLine.findUniqueOrThrow({ where: { id: line.id } })).shopCheckedAt).toBeNull();
  await db.computerOrder.delete({ where: { id: orderId } });
});

test("finished orders move to the archive; open ones are grouped by status", async ({ browser }) => {
  const secA = await login(browser, "secA");
  const done = await db.computerOrder.create({
    data: { status: "DELIVERED", closedAt: new Date(), employeeName: "Arkiv Eksempel", answers: {}, notes: [], approvals: [], totalOre: 0 },
  });
  try {
    await secA.goto("/administration/bestillinger");
    await expect(secA.getByRole("heading", { name: /^Kladder/ })).toBeVisible();
    await expect(secA.getByRole("heading", { name: /^Klar til bestilling/ })).toBeVisible();
    await expect(secA.getByText("Arkiv Eksempel")).toHaveCount(0);
    await secA.getByRole("link", { name: "Arkiv" }).click();
    await expect(secA.getByRole("heading", { name: /^Leveret/ })).toBeVisible();
    await expect(secA.getByText("Arkiv Eksempel")).toBeVisible();
  } finally {
    await db.computerOrder.delete({ where: { id: done.id } });
  }
});

test("only ADMIN keeps the department heads; a MacBook approval names one", async ({ browser }) => {
  expect(await outcome(await login(browser, "secA"), "/administration/afdelingsledere")).toBe("404");
  expect(await outcome(await login(browser, "secA"), "/admin")).toBe("404");
  expect(await outcome(await login(browser, "lead"), "/admin")).toBe("307 → /");

  const admin = await login(browser, "admin");
  await admin.goto("/admin");
  await expect(admin.getByRole("link", { name: /Afdelingsledere/ })).toContainText("Listen er tom");
  await admin.goto("/administration/afdelingsledere");
  await admin.getByLabel("Navn").first().fill("Test Afdelingsleder");
  await admin.getByLabel("Institut / afdeling (valgfri)").fill("Institut for Test");
  await admin.getByRole("button", { name: "Tilføj" }).click();
  await expect.poll(() => db.departmentHead.count({ where: { name: "Test Afdelingsleder" } })).toBe(1);
  const head = await db.departmentHead.findFirstOrThrow({ where: { name: "Test Afdelingsleder" } });

  // The secretary picks the head; the order keeps the name.
  const secA = await login(browser, "secA");
  await secA.goto("/administration/bestillinger/ny");
  await secA.locator("#employeeName").fill("Mac Medarbejder");
  const group = (name: string) => secA.getByRole("radiogroup", { name, exact: true });
  await group("Er der en computer ved det skrivebord, medarbejderen skal bruge?").getByRole("radio", { name: "Nej" }).click();
  await group("Hvilken computer skal medarbejderen have?").getByRole("radio", { name: /MacBook/ }).click();
  await group("Har afdelingslederen godkendt en MacBook?").getByRole("radio", { name: "Nej" }).click();
  // Without approval there is no MacBook to pick, and no Windows model either: the secretary chooses Windows above.
  await expect(secA.getByRole("alert").filter({ hasText: "Vælg Windows-bærbar ovenfor" })).toBeVisible();
  await expect(group("Hvilken Windows-bærbar?")).toHaveCount(0);
  await group("Har afdelingslederen godkendt en MacBook?").getByRole("radio", { name: "Ja" }).click();
  await secA.getByLabel("Hvilken afdelingsleder har godkendt?").selectOption({ label: "Test Afdelingsleder (Institut for Test)" });
  await expect(group("Hvilken MacBook?").getByRole("radio", { name: /anbefalet/ })).toHaveCount(1);
  await group("Hvilken MacBook?").getByRole("radio", { name: /anbefalet/ }).click();
  for (const [q, a] of [["Skærme", "0"], ["Dockingstation", "Nej"], ["Tastatur og mus", "Ja"], ["Hvor mange skærme skal der være i alt, også dem der står der i forvejen?", "0"], ["Skal der bruges en forlængerledning?", "Ja"]]) {
    await group(q).getByRole("radio", { name: a, exact: true }).click();
  }
  await secA.getByRole("button", { name: "Gem bestilling" }).click();
  await secA.waitForURL(/bestillinger\/c/);
  await expect(secA.getByText("MacBook godkendt af afdelingsleder Test Afdelingsleder")).toBeVisible();
  const order = await db.computerOrder.findFirstOrThrow({ where: { employeeName: "Mac Medarbejder" }, include: { lines: true } });
  expect(order.macApprovedBy).toBe("Test Afdelingsleder");
  expect(order.lines.map((l) => l.code)).toContain("POWER_STRIP");

  // Deleting the head later doesn't change the order.
  await admin.goto("/administration/afdelingsledere");
  await admin.getByRole("button", { name: "Slet Test Afdelingsleder" }).click();
  await expect.poll(() => db.departmentHead.count({ where: { id: head.id } })).toBe(0);
  expect((await db.computerOrder.findUniqueOrThrow({ where: { id: order.id } })).macApprovedBy).toBe("Test Afdelingsleder");
  await db.computerOrder.delete({ where: { id: order.id } });
});

test("the price check's API: only an ADMIN's key works; small changes applied, the rest flagged", async ({ playwright, browser }) => {
  const api = await playwright.request.newContext({ baseURL: BASE_URL });
  const key = async (who: string, revoked = false) => {
    const raw = generateToken();
    const u = await db.user.findUniqueOrThrow({ where: { email: who === "admin" ? ADMIN.email : mail(who) } });
    await db.shopHelperToken.create({ data: { userId: u.id, tokenHash: hashToken(raw), revokedAt: revoked ? new Date() : null } });
    return { Authorization: `Bearer ${raw}` };
  };
  const admin = await key("admin");

  // No key, a made-up key, a revoked key, a deactivated user: 401. A secretary's or a lead's key: 404.
  expect((await api.get("/api/hjaelper/katalog")).status()).toBe(401);
  expect((await api.get("/api/hjaelper/katalog", { headers: { Authorization: `Bearer ${generateToken()}` } })).status()).toBe(401);
  expect((await api.get("/api/hjaelper/katalog", { headers: await key("admin", true) })).status()).toBe(401);
  expect((await api.get("/api/hjaelper/katalog", { headers: await key("secA") })).status()).toBe(404);
  expect((await api.get("/api/hjaelper/katalog", { headers: await key("lead") })).status()).toBe(404);
  await db.user.update({ where: { email: mail("disabled") }, data: { status: "DISABLED" } });
  expect((await api.get("/api/hjaelper/katalog", { headers: await key("disabled") })).status()).toBe(401);
  expect((await api.post("/api/hjaelper/priser", { headers: await key("secA"), data: { items: [] } })).status()).toBe(404);

  const catalog = await api.get("/api/hjaelper/katalog", { headers: admin });
  expect(catalog.status()).toBe(200);
  const body = await catalog.json();
  expect(body.items.find((i: { code: string }) => i.code === "DOCK")).toMatchObject({ webshopPath: "/hp-usb-c-dock-g6", unitPriceOre: 70_500 });

  // A small change is applied; a big one and a missing option are flagged; saving on Katalog clears a flag.
  const report = (items: object[]) => api.post("/api/hjaelper/priser", { headers: admin, data: { items } });
  expect((await report([{ code: "DOCK", found: "yes" }])).status()).toBe(400);
  const res = await report([
    { code: "DOCK", found: true, priceOre: 71_500, optionFound: null },
    { code: "MON_27", found: true, priceOre: 299_900, optionFound: null },
    { code: "DP_CABLE_2M", found: true, priceOre: null, optionFound: false },
  ]);
  expect(await res.json()).toEqual({ checked: 3, changed: 1, flagged: 2 });
  try {
    const dock = await db.catalogItem.findUniqueOrThrow({ where: { code: "DOCK" } });
    expect(dock.unitPriceOre).toBe(71_500);
    expect(dock.priceCheckedAt!.getTime()).toBeGreaterThan(Date.now() - 60_000);
    expect((await db.catalogItem.findUniqueOrThrow({ where: { code: "MON_27" } })).unitPriceOre).toBe(137_900);
    expect(await db.auditLog.count({ where: { action: "catalog.helper.prices", actor: { email: ADMIN.email } } })).toBeGreaterThanOrEqual(1);
    const page = await login(browser, "admin");
    await page.goto("/admin");
    await expect(page.getByRole("link", { name: /Katalog/ })).toContainText("2 fra pristjekket");
    await page.goto("/administration/katalog");
    await expect(page.getByText('Valget "Length: 2M" findes ikke længere i webshoppen.')).toBeVisible();
  } finally {
    await db.catalogItem.update({ where: { code: "DOCK" }, data: { unitPriceOre: 70_500 } });
    await db.catalogItem.updateMany({ where: { code: { in: ["MON_27", "DP_CABLE_2M"] } }, data: { helperFlag: null } });
    await db.shopHelperToken.deleteMany({});
  }
  await api.dispose();
});

test("ADMIN makes a price-check key on the profile page (shown once); others don't see the section", async ({ browser }) => {
  const admin = await login(browser, "admin");
  await admin.goto("/profil");
  await admin.getByRole("button", { name: "Lav en nøgle" }).click();
  const shown = await admin.getByLabel(/Din nye nøgle/).inputValue();
  expect(shown).toMatch(/^[A-Za-z0-9_-]{43}$/);
  const row = await db.shopHelperToken.findFirstOrThrow({ where: { user: { email: ADMIN.email }, revokedAt: null } });
  expect(row.tokenHash).toBe(hashToken(shown));

  await admin.reload();
  await expect(admin.getByLabel(/Din nye nøgle/)).toHaveCount(0);
  await admin.getByRole("button", { name: "Tilbagekald" }).click();
  await expect.poll(async () => (await db.shopHelperToken.findUniqueOrThrow({ where: { id: row.id } })).revokedAt).not.toBeNull();
  await db.shopHelperToken.deleteMany({});

  for (const who of ["secA", "lead"]) {
    const page = await login(browser, who);
    await page.goto("/profil");
    await expect(page.getByRole("heading", { name: "Pristjek af webshoppen" })).toHaveCount(0);
  }
});

test("a secretary fills in an event from a template; teknik users get 404 and can't save it", async ({ browser }) => {
  const secA = await login(browser, "secA");
  await secA.goto("/administration/bestillinger");
  await secA.getByRole("link", { name: "Arrangementer", exact: true }).click();
  await secA.waitForURL("**/administration/arrangementer");
  await secA.getByRole("link", { name: "Nyt arrangement" }).click();
  await secA.waitForURL("**/administration/arrangementer/ny");

  // Nothing filled in: the errors are at the fields.
  await secA.getByRole("button", { name: "Gem arrangement" }).click();
  await expect(secA.locator("#title-error")).toBeVisible();
  await expect(secA.locator("#kind-error")).toHaveText("Vælg en type");

  // The kind fills in what a PhD defence usually needs; the helper's set-up follows the start time.
  await secA.getByRole("radiogroup", { name: "Hvilken slags arrangement?" }).getByRole("radio", { name: "Ph.d.-forsvar" }).click();
  await secA.fill("#title", "Areas-forsvar");
  const day = addDays(toDateInput(new Date()), 3);
  await secA.fill("#date", day.split("-").reverse().join("/"));
  await secA.fill("#startTime", "13:00");
  await secA.fill("#organiserName", "Areas Arrangør");
  await secA.locator("#organiserPhone").focus();
  await expect(secA.locator("#helperSetupAt")).toHaveValue("12:30");
  await expect(secA.getByLabel("Kaffe og te")).toBeChecked();
  await expect(secA.locator("#budgetKr")).toHaveValue("1500"); // "Mere" opened by itself
  await expect(secA.getByText("Bestil forplejning nu – under en uge til")).toBeVisible();
  await secA.getByRole("button", { name: "Gem arrangement" }).click();
  await secA.waitForURL(/\/administration\/arrangementer\/c[a-z0-9]+$/);
  const id = secA.url().split("/").pop()!;
  ids.secEvent = id;
  const saved = await db.secretaryEvent.findUniqueOrThrow({ where: { id } });
  expect(saved).toMatchObject({ title: "Areas-forsvar", kind: "PHD_FORSVAR", coffee: true, budgetKr: 1500, posters: 8, helperSetupAt: "12:30", helperCleanup: true, organiserName: "Areas Arrangør" });
  await expect(secA.getByText("Bestil forplejning nu – under en uge til")).toBeVisible();
  await expect(secA.getByText(/^Sidst ændret af Areas /)).toBeVisible();

  for (const who of ["evHelper", "evLead"]) {
    const page = await login(browser, who);
    expect(await outcome(page, `/administration/arrangementer/${id}`), who).toBe("404");
    expect(await outcome(page, `/administration/arrangementer/${id}/rediger`), who).toBe("404");
  }

  // A real save from the edit page, replayed: refused for teknik users, allowed for a colleague.
  await secA.getByRole("link", { name: "Redigér" }).click();
  await expect(secA.locator("#title")).toHaveValue("Areas-forsvar");
  const save = await capture(secA, () => secA.getByRole("button", { name: "Gem arrangement" }).click());
  const renamed = (title: string) => {
    // The base's values are the form's own object when nothing was changed, sent as a reference ("$0:1"): spell them out.
    const [eventId, input, base] = JSON.parse(save.body.toString()) as [string, Record<string, unknown>, { version: string }];
    return JSON.stringify([eventId, { ...input, title }, { ...base, values: input }]);
  };
  for (const who of ["evHelper", "evLead"]) await replay(await login(browser, who), save, renamed(`Overskrevet af ${who}`));
  expect((await db.secretaryEvent.findUniqueOrThrow({ where: { id } })).title).toBe("Areas-forsvar");
  await replay(await login(browser, "secB"), save, renamed("Rettet af en kollega"));
  expect((await db.secretaryEvent.findUniqueOrThrow({ where: { id } })).title).toBe("Rettet af en kollega");
});

test("two secretaries edit one event: other fields merge, the same field is a conflict", async ({ browser }) => {
  const id = ids.secEvent;
  const secA = await login(browser, "secA");
  const secB = await login(browser, "secB");
  await secA.goto(`/administration/arrangementer/${id}/rediger`);
  await secB.goto(`/administration/arrangementer/${id}/rediger`);

  await secB.fill("#guests", "60");
  await secB.fill("#location", "Lokale B");
  await secB.getByRole("button", { name: "Gem arrangement" }).click();
  await secB.waitForURL(`**/administration/arrangementer/${id}`);

  await secA.fill("#guests", "50");
  await secA.fill("#title", "Areas-forsvar (A)");
  // A time that can't be read stops the save at the field (it isn't sent as empty).
  await secA.fill("#endTime", "25:00");
  await secA.getByRole("button", { name: "Gem arrangement" }).click();
  await expect(secA.getByText("Skriv tt:mm")).toBeVisible();
  await expect(secA.locator("#endTime")).toBeFocused();
  await expect(secA.locator("#endTime")).toHaveValue("25:00");
  await secA.fill("#endTime", "");

  await secA.getByRole("button", { name: "Gem arrangement" }).click();
  await expect(secA.getByRole("alert").filter({ hasText: "Feltet" })).toContainText("Feltet Antal gæster er ændret af en anden imens");
  // My own value stays in the field, the saved one next to it.
  await expect(secA.locator("#guests")).toHaveValue("50");
  await expect(secA.locator("#guests-error")).toContainText("Gemt nu: «60»");
  await expect(secA.locator("#title")).toHaveValue("Areas-forsvar (A)");
  await expect(secA.locator("#location")).toHaveValue("Lokale B"); // the other's change to a field I didn't touch
  expect((await db.secretaryEvent.findUniqueOrThrow({ where: { id } })).title).toBe("Rettet af en kollega");

  await secA.locator("#guests-error").getByRole("button", { name: "Brug den gemte" }).click();
  await expect(secA.locator("#guests")).toHaveValue("60");
  await secA.getByRole("button", { name: "Gem arrangement" }).click();
  await secA.waitForURL(new RegExp(`/administration/arrangementer/${id}$`));
  expect(await db.secretaryEvent.findUniqueOrThrow({ where: { id } })).toMatchObject({ title: "Areas-forsvar (A)", guests: 60, location: "Lokale B" });

  // Saving my value again after a conflict applies it on purpose.
  await secA.goto(`/administration/arrangementer/${id}/rediger`);
  await secB.goto(`/administration/arrangementer/${id}/rediger`);
  await secB.fill("#guests", "70");
  await secB.getByRole("button", { name: "Gem arrangement" }).click();
  await secB.waitForURL(new RegExp(`/administration/arrangementer/${id}$`));
  await secA.fill("#guests", "55");
  await secA.getByRole("button", { name: "Gem arrangement" }).click();
  await expect(secA.locator("#guests-error")).toContainText("Gemt nu: «70»");
  await secA.getByRole("button", { name: "Gem arrangement" }).click();
  await secA.waitForURL(new RegExp(`/administration/arrangementer/${id}$`));
  expect((await db.secretaryEvent.findUniqueOrThrow({ where: { id } })).guests).toBe(55);

  // Someone else's change to another field is kept, and the event page says so (by field name).
  await secA.goto(`/administration/arrangementer/${id}/rediger`);
  await secB.goto(`/administration/arrangementer/${id}/rediger`);
  await secB.fill("#location", "Lokale C");
  await secB.getByRole("button", { name: "Gem arrangement" }).click();
  await secB.waitForURL(new RegExp(`/administration/arrangementer/${id}$`));
  await secA.fill("#title", "Areas-forsvar");
  await secA.getByRole("button", { name: "Gem arrangement" }).click();
  await secA.waitForURL(new RegExp(`/administration/arrangementer/${id}\\?flettet=location$`));
  await expect(secA.getByRole("status").filter({ hasText: "Gemt – også ændringer fra en anden (Sted)." })).toBeVisible();
  expect(await db.secretaryEvent.findUniqueOrThrow({ where: { id } })).toMatchObject({ title: "Areas-forsvar", location: "Lokale C", guests: 55 });
});

test("a linked event: secretaries see the teknik side, coordinators the secretariat's; helpers don't", async ({ browser }) => {
  const id = ids.secEvent;
  const start = new Date(Date.now() + 4 * 86_400_000);
  const lead = await db.user.findUniqueOrThrow({ where: { email: mail("evLead") } });
  const helper = await db.user.findUniqueOrThrow({ where: { email: mail("evHelper") } });
  const teknik = await db.event.create({
    data: {
      refYear: 2099,
      refNumber: 900,
      title: "Areas-teknik",
      startsAt: start,
      endsAt: new Date(+start + 2 * 3600_000),
      status: "PUBLISHED",
      location: "Store sal",
      projector: true,
      generalNotes: "Areas generelt",
      shifts: { create: [{ kind: "AFVIKLING", startsAt: start, endsAt: new Date(+start + 2 * 3600_000), helpersNeeded: 1 }] },
      notes: { create: [{ authorId: lead.id, body: "Areas koordinatornote" }, { authorId: helper.id, body: "Areas hjælpernote" }] },
    },
  });
  ids.teknikEvent = teknik.id;
  await db.invitation.create({ data: { eventId: teknik.id, userId: helper.id, status: "ACCEPTED", respondedAt: new Date() } });
  // A draft near the date isn't offered (helpers can't see it either).
  const draft = await db.event.create({ data: { refYear: 2099, refNumber: 901, title: "Areas-kladde", startsAt: start, status: "DRAFT" } });
  ids.teknikDraft = draft.id;

  const secA = await login(browser, "secA");
  await secA.goto(`/administration/arrangementer/${id}`);
  await expect(secA.locator(`#teknik-event option[value="${draft.id}"]`)).toHaveCount(0);
  await secA.getByLabel("Kobl til teknik-arrangement").selectOption(teknik.id);
  await secA.getByRole("button", { name: "Kobl sammen", exact: true }).click();
  const section = secA.getByRole("region", { name: "Teknik" });
  await expect(section.getByRole("status")).toHaveText("Arrangementerne er koblet sammen.");
  await expect(section.getByText("Areas-teknik")).toBeVisible();
  await expect(section.getByText("Projektor", { exact: true })).toBeVisible();
  await expect(section.getByText("Areas koordinatornote")).toBeVisible();
  await expect(section.getByText("Areas generelt")).toBeVisible();
  await expect(section.getByText("Areas hjælpernote")).toHaveCount(0);
  await expect(section.getByText("Areas evHelper")).toHaveCount(0);
  expect((await db.secretaryEvent.findUniqueOrThrow({ where: { id } })).eventId).toBe(teknik.id);

  const coordinator = await login(browser, "evLead");
  await coordinator.goto(`/admin/arrangementer/${teknik.id}`);
  await expect(coordinator.getByRole("heading", { name: "Sekretariat" })).toBeVisible();
  await expect(coordinator.getByText("Areas Arrangør")).toBeVisible();

  const helperPage = await login(browser, "evHelper");
  await helperPage.goto(`/arrangementer/${teknik.id}`);
  await expect(helperPage.getByRole("heading", { name: "Areas-teknik" })).toBeVisible();
  await expect(helperPage.getByText("Sekretariat")).toHaveCount(0);
  await expect(helperPage.getByText("Areas Arrangør")).toHaveCount(0);
  expect(await outcome(helperPage, `/admin/arrangementer/${teknik.id}`)).toBe("307 → /"); // the coordinator page sends helpers home

  // Unlinking removes only the link the page showed.
  await secA.getByRole("button", { name: "Fjern kobling" }).click();
  await secA.getByRole("button", { name: "Fortryd" }).click(); // asks first
  expect((await db.secretaryEvent.findUniqueOrThrow({ where: { id } })).eventId).toBe(teknik.id);
  await secA.getByRole("button", { name: "Fjern kobling" }).click();
  await secA.getByRole("button", { name: "Ja, fjern kobling" }).click();
  await expect(section.getByRole("status")).toHaveText("Koblingen er fjernet.");
  await expect(secA.getByLabel("Kobl til teknik-arrangement")).toBeVisible();
  expect((await db.secretaryEvent.findUniqueOrThrow({ where: { id } })).eventId).toBeNull();
});
