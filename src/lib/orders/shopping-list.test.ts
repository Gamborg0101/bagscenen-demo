import { describe, expect, it } from "vitest";
import { ORG } from "@/lib/org";
import { completeAnswers, emptyAnswers, NEO_SCREENS_ISSUE, type AnswersInput } from "./answers";
import { catalogFromMigrations } from "./catalog-from-migrations";
import { buildShoppingList, formatKr, MAC_APPROVAL, type CatalogEntry } from "./shopping-list";

// The catalog exactly as the migrations leave it.
const catalog: CatalogEntry[] = catalogFromMigrations().map((r) => ({
  code: r.code as string,
  webshopName: r.webshopName as string,
  option: r.option as string | null,
  included: r.included as string | null,
  noDeliveryDate: r.noDeliveryDate as boolean,
  unitPriceOre: r.unitPriceOre as number,
  active: r.active as boolean,
}));

const used = new Set<string>();

const NOTE = {
  builtInDock: "Ingen separat dockingstation nødvendig – den nye skærm har en indbygget. Tilslut den bærbare til den nye skærm med USB-C-kablet.",
  macTwoNew: "Mac med 2 skærme: tilslut hver skærm med sit eget USB-C-kabel (følger med skærmene). En Mac kan ikke vise to forskellige skærme gennem en dockingstation eller ved at kæde skærmene.",
  macTwoKept: "Mac med 2 eksisterende skærme: tilslut den ene gennem dockingstationen og den anden direkte til Mac'en med USB-C–HDMI-adapteren og HDMI-kablet på listen.",
  airDelivery: `${ORG.itDepartment} har i øjeblikket ingen leveringsdato på MacBook Air 13" M5.`,
  desktopNoKbm: "Der er bestilt en stationær computer uden tastatur og mus – tjek at skrivebordet har dem.",
  desktopNoMonitor: "Der er bestilt en stationær computer uden skærm – tjek at skrivebordet har en.",
};

/** A desk with nothing on it, and nothing wanted; each test says what differs. */
const nothing: AnswersInput = { ...emptyAnswers, deskHasComputer: false, deskMonitors: 0, deskDock: false, deskKbm: false, monitorsWanted: 0, kbm: "NONE", powerStrip: false };
/** An approved MacBook, approved by a (made-up) department head. */
const approved = { requestedComputer: "MACBOOK", macApproved: true, macApproverId: "cdepthead0000000000000001" } as const;

function list(input: Partial<AnswersInput>) {
  const { answers, missing } = completeAnswers({ ...nothing, ...input });
  if (!answers) throw new Error(`Unanswered: ${missing.join(", ")}`);
  const result = buildShoppingList(answers, catalog);
  for (const l of result.lines) used.add(l.code);
  return {
    ...result,
    codes: result.lines.map((l) => (l.quantity === 1 ? l.code : `${l.code}×${l.quantity}`)),
    totalKr: result.totalOre / 100,
  };
}

describe("scenario matrix", () => {
  it("1 · new Windows laptop Standard 14\", one new 24\" monitor, Danish keyboard and mouse", () => {
    const r = list({ requestedComputer: "PC_LAPTOP", pcModel: "PC_STD14", monitorsWanted: 1, monitorSize: "24", kbm: "STANDARD", layout: "DA" });
    expect(r.codes).toEqual(["PC_STD14", "MON_24", "KBM_STD_PC"]);
    expect(r.notes).toEqual([NOTE.builtInDock]);
    expect(r.totalKr).toBe(6718);
  });

  it("2 · approved MacBook Pro 14\" M6 at a desk with 2 monitors, no dock", () => {
    const r = list({ ...approved, macModel: "MAC_PRO14", deskMonitors: 2, deskKbm: true, monitorsWanted: 2 });
    expect(r.codes).toEqual(["MAC_PRO14", "MAC_MAGSAFE", "MAC_CHARGER_70W", "DOCK", "DP_CABLE_2M", "MAC_HDMI_ADAPTER", "HDMI_CABLE_2M"]);
    expect(r.notes).toEqual([NOTE.macTwoKept]);
    expect(r.approvals).toEqual([MAC_APPROVAL]);
    expect(r.totalKr).toBe(17055);
  });

  it("3 · new Windows laptop Performance 16\", mouse only", () => {
    const r = list({ requestedComputer: "PC_LAPTOP", pcModel: "PC_PERF16", kbm: "MOUSE" });
    expect(r.codes).toEqual(["PC_PERF16", "MOUSE_PC"]);
    expect(r.notes).toEqual([]);
    expect(r.derived.platform).toBe("PC");
    expect(r.approvals).toEqual([]);
    expect(r.totalKr).toBe(10186);
  });

  it("4 · MacBook at the desk with 1 monitor, wants 2 × 27\", English keyboard", () => {
    const r = list({ deskHasComputer: true, deskComputer: "MACBOOK", deskMonitors: 1, monitorsWanted: 2, monitorSize: "27", kbm: "STANDARD", layout: "EN" });
    expect(r.codes).toEqual(["MON_27", "DOCK", "DP_CABLE_2M", "KB_STD_MAC_EN", "MOUSE_MAC"]);
    expect(r.notes).toEqual([]);
    expect(r.totalKr).toBe(3284);
  });

  it("5 · new Windows desktop with nothing else", () => {
    const r = list({ requestedComputer: "PC_DESKTOP" });
    expect(r.codes).toEqual(["PC_DESKTOP"]);
    expect(r.notes).toEqual([NOTE.desktopNoKbm, NOTE.desktopNoMonitor]);
    expect(r.totalKr).toBe(7421);
  });

  it("6 · new Windows desktop with 2 new 34\" monitors", () => {
    const r = list({ requestedComputer: "PC_DESKTOP", deskKbm: true, monitorsWanted: 2, monitorSize: "34" });
    expect(r.codes).toEqual(["PC_DESKTOP", "MON_34×2", "DP_CABLE_2M", "HDMI_CABLE_2M"]);
    expect(r.notes).toEqual([]);
    expect(r.totalKr).toBe(11420);
  });

  it("7 · everything is already at the desk", () => {
    const r = list({ deskHasComputer: true, deskComputer: "PC_LAPTOP", deskMonitors: 2, deskDock: true, deskKbm: true, monitorsWanted: 2 });
    expect(r.codes).toEqual([]);
    expect(r.notes).toEqual([]);
    expect(r.totalKr).toBe(0);
  });

  it("8 · approved MacBook Air with 2 new 24\" monitors and a Danish keyboard", () => {
    const r = list({ ...approved, macModel: "MAC_AIR13", monitorsWanted: 2, monitorSize: "24", kbm: "STANDARD", layout: "DA" });
    expect(r.codes).toEqual(["MAC_AIR13", "MAC_MAGSAFE", "MAC_CHARGER_30W", "MON_24×2", "KB_STD_MAC", "MOUSE_MAC"]);
    expect(r.notes).toEqual([NOTE.macTwoNew, NOTE.airDelivery]);
    expect(r.approvals).toEqual([MAC_APPROVAL]);
    expect(r.totalKr).toBe(14093);
  });

  it("9 · new Windows laptop Standard 16\" at a desk with 2 monitors, no dock", () => {
    const r = list({ requestedComputer: "PC_LAPTOP", pcModel: "PC_STD16", deskMonitors: 2, deskKbm: true, monitorsWanted: 2 });
    expect(r.codes).toEqual(["PC_STD16", "DOCK", "DP_CABLE_2M×2"]);
    expect(r.notes).toEqual([]);
    expect(r.totalKr).toBe(7702);
  });

  it("10 · Windows laptop at a desk with 1 monitor, wants 2 with a new 34\"", () => {
    const r = list({ deskHasComputer: true, deskComputer: "PC_LAPTOP", deskMonitors: 1, deskKbm: true, monitorsWanted: 2, monitorSize: "34" });
    expect(r.codes).toEqual(["MON_34", "HDMI_CABLE_2M"]);
    expect(r.notes).toEqual([NOTE.builtInDock]);
    expect(r.totalKr).toBe(2012);
  });
});

describe("rules", () => {
  it("orders nothing when fewer monitors are wanted than are at the desk", () => {
    const r = list({ deskHasComputer: true, deskComputer: "PC_LAPTOP", deskMonitors: 2, deskDock: true, deskKbm: true, monitorsWanted: 1 });
    expect(r.derived.kept).toBe(1);
    expect(r.codes).toEqual([]);
  });

  it("uses 27\" when new monitors are needed and no size was chosen", () => {
    expect(list({ deskHasComputer: true, deskComputer: "PC_LAPTOP", monitorsWanted: 1 }).codes).toEqual(["MON_27"]);
  });

  it("ignores a leftover monitor size when no new monitors are needed", () => {
    const r = list({ deskHasComputer: true, deskComputer: "PC_LAPTOP", deskMonitors: 2, deskKbm: true, monitorsWanted: 2, monitorSize: "34" });
    expect(r.codes).toEqual(["DOCK", "DP_CABLE_2M×2"]);
  });

  it("ignores a keyboard choice when keyboard and mouse are at the desk", () => {
    expect(list({ deskHasComputer: true, deskComputer: "PC_LAPTOP", deskKbm: true, kbm: "STANDARD" }).codes).toEqual([]);
  });

  it.each([
    ["PC_LAPTOP", "DA", ["KBM_STD_PC"]],
    ["PC_LAPTOP", "EN", ["KBM_STD_PC_EN"]],
    ["PC_DESKTOP", "DA", ["KBM_STD_PC"]],
    ["PC_DESKTOP", "EN", ["KBM_STD_PC_EN"]],
    ["MACBOOK", "DA", ["KB_STD_MAC", "MOUSE_MAC"]],
    ["MACBOOK", "EN", ["KB_STD_MAC_EN", "MOUSE_MAC"]],
  ] as const)("standard keyboard and mouse for a %s in %s", (computer, layout, codes) => {
    expect(list({ deskHasComputer: true, deskComputer: computer, kbm: "STANDARD", layout }).codes).toEqual(codes);
  });

  it("defaults the keyboard layout to Danish", () => {
    expect(list({ deskHasComputer: true, deskComputer: "PC_LAPTOP", kbm: "STANDARD" }).codes).toEqual(["KBM_STD_PC"]);
  });

  it.each([
    ["PC_LAPTOP", "MOUSE_PC"],
    ["MACBOOK", "MOUSE_MAC"],
  ] as const)("mouse only for a %s", (computer, code) => {
    expect(list({ deskHasComputer: true, deskComputer: computer, kbm: "MOUSE" }).codes).toEqual([code]);
  });

  it.each([
    ["PC_STD14"],
    ["PC_STD16"],
    ["PC_PERF14"],
    ["PC_PERF16"],
  ] as const)("a new Windows laptop %s comes alone (charger included)", (pcModel) => {
    expect(list({ requestedComputer: "PC_LAPTOP", pcModel }).codes).toEqual([pcModel]);
  });

  it.each([
    ["MAC_AIR13", "MAC_CHARGER_30W"],
    ["MAC_PRO14", "MAC_CHARGER_70W"],
    ["MAC_PRO14_PRO", "MAC_CHARGER_70W"],
  ] as const)("an approved %s comes with MagSafe cable and %s", (macModel, charger) => {
    const r = list({ ...approved, macModel });
    expect(r.codes).toEqual([macModel, "MAC_MAGSAFE", charger]);
    expect(r.approvals).toEqual([MAC_APPROVAL]);
  });

  it("a MacBook Neo charges over USB-C: no MagSafe, the 30W adapter", () => {
    const r = list({ ...approved, macModel: "MAC_NEO13" });
    expect(r.codes).toEqual(["MAC_NEO13", "MAC_CHARGER_30W"]);
    expect(r.lines[0]).toMatchObject({ unitPriceOre: 570_000, option: "Lagringsplads: 512GB", included: "USB-C cable included" });
  });

  it("a MacBook Neo can't have two screens: it drives only one external screen", () => {
    expect(completeAnswers({ ...nothing, ...approved, macModel: "MAC_NEO13", monitorsWanted: 2 }).missing).toEqual([NEO_SCREENS_ISSUE]);
    expect(completeAnswers({ ...nothing, ...approved, macModel: "MAC_NEO13", deskMonitors: 2, monitorsWanted: 2 }).missing).toEqual([NEO_SCREENS_ISSUE]);
    expect(list({ ...approved, macModel: "MAC_NEO13", monitorsWanted: 1 }).codes).toEqual(["MAC_NEO13", "MAC_CHARGER_30W", "MON_27"]);
  });

  it("orders no computer when one is at the desk, even a MacBook", () => {
    const r = list({ deskHasComputer: true, deskComputer: "MACBOOK", requestedComputer: "PC_LAPTOP", pcModel: "PC_STD14" });
    expect(r.codes).toEqual([]);
    expect(r.approvals).toEqual([]);
    expect(r.derived.platform).toBe("MAC");
  });

  it("uses the dock already at the desk", () => {
    const r = list({ deskHasComputer: true, deskComputer: "PC_LAPTOP", deskMonitors: 1, deskDock: true, monitorsWanted: 1 });
    expect(r.derived.useDock).toBe(true);
    expect(r.codes).toEqual([]);
  });

  it("gives a desktop no dock, even with monitors at the desk", () => {
    expect(list({ requestedComputer: "PC_DESKTOP", deskMonitors: 2, deskKbm: true, monitorsWanted: 2 }).codes).toEqual(["PC_DESKTOP"]);
  });

  it("connects a Mac's second existing monitor directly, also with a dock at the desk", () => {
    const r = list({ deskHasComputer: true, deskComputer: "MACBOOK", deskMonitors: 2, deskDock: true, deskKbm: true, monitorsWanted: 2 });
    expect(r.codes).toEqual(["MAC_HDMI_ADAPTER", "HDMI_CABLE_2M"]);
    expect(r.notes).toEqual([NOTE.macTwoKept]);
  });

  it("a desktop with one new 34\" monitor gets only the DisplayPort cable", () => {
    expect(list({ requestedComputer: "PC_DESKTOP", deskKbm: true, monitorsWanted: 1, monitorSize: "34" }).codes).toEqual([
      "PC_DESKTOP",
      "MON_34",
      "DP_CABLE_2M",
    ]);
  });

  it("a laptop with two new 34\" monitors gets an HDMI cable", () => {
    expect(list({ deskHasComputer: true, deskComputer: "PC_LAPTOP", deskKbm: true, monitorsWanted: 2, monitorSize: "34" }).codes).toEqual([
      "MON_34×2",
      "HDMI_CABLE_2M",
    ]);
  });

  it("adds a power strip to an empty desk when asked", () => {
    const r = list({ requestedComputer: "PC_LAPTOP", pcModel: "PC_STD14", monitorsWanted: 1, monitorSize: "27", powerStrip: true });
    expect(r.codes).toEqual(["PC_STD14", "MON_27", "POWER_STRIP"]);
  });

  it("notes any picked product the shop can't deliver yet, from the catalog", () => {
    const { answers } = completeAnswers({ ...nothing, deskHasComputer: true, deskComputer: "PC_LAPTOP", kbm: "MOUSE" });
    const r = buildShoppingList(answers!, catalog.map((c) => (c.code === "MOUSE_PC" ? { ...c, noDeliveryDate: true } : c)));
    expect(r.notes).toEqual([`${ORG.itDepartment} har i øjeblikket ingen leveringsdato på Logitech M240 for Business.`]);
  });

  it("gives no keyboard warning for a new desktop when a mouse is ordered", () => {
    expect(list({ requestedComputer: "PC_DESKTOP", monitorsWanted: 1, kbm: "MOUSE" }).notes).toEqual([]);
  });

  it("marks a line whose product is missing or inactive, and leaves it out of the total", () => {
    const { answers } = completeAnswers({ ...nothing, deskHasComputer: true, deskComputer: "PC_LAPTOP", kbm: "MOUSE" });
    const r = buildShoppingList(answers!, catalog.map((c) => (c.code === "MOUSE_PC" ? { ...c, active: false } : c)));
    expect(r.lines).toMatchObject([{ code: "MOUSE_PC", available: false, lineTotalOre: 0 }]);
    expect(r.totalOre).toBe(0);
  });

  it("keeps totals in whole øre", () => {
    const r = list({ requestedComputer: "PC_LAPTOP", pcModel: "PC_STD16", deskMonitors: 2, deskKbm: true, monitorsWanted: 2 });
    expect(r.lines.every((l) => Number.isInteger(l.lineTotalOre))).toBe(true);
    expect(r.totalOre).toBe(770_200);
    expect(formatKr(r.totalOre)).toBe("7.702 kr.");
  });
});

describe("completeAnswers", () => {
  it("lists the questions still unanswered", () => {
    const { answers, missing } = completeAnswers(emptyAnswers);
    expect(answers).toBeNull();
    expect(missing).toContain("Er der en computer ved skrivebordet?");
  });

  it("can't complete an unapproved MacBook: the secretary picks a Windows laptop instead", () => {
    expect(completeAnswers({ ...nothing, requestedComputer: "MACBOOK", macApproved: false, pcModel: "PC_STD14" }).missing).toEqual([
      "Vælg Windows-bærbar, eller få godkendelsen først",
    ]);
  });

  it("asks which department head approved a MacBook", () => {
    expect(completeAnswers({ ...nothing, requestedComputer: "MACBOOK", macApproved: true, macModel: "MAC_AIR13" }).missing).toEqual([
      "Hvilken afdelingsleder har godkendt?",
    ]);
  });

  it("drops answers that don't apply", () => {
    const { answers } = completeAnswers({ ...nothing, requestedComputer: "PC_LAPTOP", macApproved: false, macApproverId: approved.macApproverId, pcModel: "PC_STD14", macModel: "MAC_AIR13" });
    expect(answers).toMatchObject({ pcModel: "PC_STD14", macModel: null, macApproved: null, macApproverId: null, layout: null, monitorSize: null });
  });

  it("asks about a power strip only for an empty desk", () => {
    expect(completeAnswers({ ...nothing, requestedComputer: "PC_DESKTOP", powerStrip: null }).missing).toEqual(["Skal der bruges en forlængerledning?"]);
    const withMonitor = completeAnswers({ ...nothing, requestedComputer: "PC_DESKTOP", deskMonitors: 1, monitorsWanted: 1, powerStrip: true });
    expect(withMonitor.answers?.powerStrip).toBeNull();
    const withComputer = completeAnswers({ ...nothing, deskHasComputer: true, deskComputer: "PC_LAPTOP", powerStrip: null });
    expect(withComputer.missing).toEqual([]);
  });
});

it("reaches every product in the catalog seed", () => {
  // Runs last: `used` is filled by the tests above.
  expect(catalog.map((c) => c.code).filter((code) => !used.has(code))).toEqual([]);
  expect(catalog).toHaveLength(26);
  // One row per webshop product: a price is never kept in two places.
  const products = catalog.map((c) => `${c.webshopName} | ${c.option ?? ""}`);
  expect(products.filter((p, i) => products.indexOf(p) !== i)).toEqual([]);
});
