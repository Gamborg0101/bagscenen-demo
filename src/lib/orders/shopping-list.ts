// What to order for a new employee's desk: the rules, in plain conditions.
// Pure (no DB, no dates): the order form runs it live, the server again on save.
import type { CatalogItem } from "@prisma/client";
import { ORG } from "@/lib/org";
import type { Answers, Computer, Kbm } from "./answers";
import { MAC_MODEL_LABEL, PC_MODEL_LABEL } from "./labels";

export type CatalogEntry = Pick<CatalogItem, "code" | "webshopName" | "option" | "included" | "noDeliveryDate" | "unitPriceOre" | "active">;

export type Derived = {
  computer: Computer;
  formFactor: "LAPTOP" | "DESKTOP";
  platform: "PC" | "MAC";
  newComputer: boolean;
  kept: number; // monitors at the desk that stay in use
  newMonitors: number;
  useDock: boolean; // the laptop reaches the monitors through a separate dock
  needDock: boolean; // … and there is none at the desk
  kbmWanted: Kbm;
};

export type Line = {
  code: string;
  webshopName: string;
  option: string | null;
  included: string | null;
  quantity: number;
  unitPriceOre: number;
  lineTotalOre: number;
  reason: string;
  available: boolean; // false: the code is missing or inactive in the catalog; the order can't be saved
};

export type ShoppingList = { lines: Line[]; notes: string[]; approvals: string[]; totalOre: number; derived: Derived };

export const MAC_APPROVAL = "MacBook godkendt af afdelingsleder";

export function deriveValues(a: Answers): Derived {
  // Complete answers never hold an unapproved MacBook (completeAnswers asks for a Windows laptop instead).
  const computer = (a.deskComputer ?? a.requestedComputer)!;
  const formFactor = computer === "PC_DESKTOP" ? "DESKTOP" : "LAPTOP";
  const platform = computer === "MACBOOK" ? "MAC" : "PC";
  const kept = Math.min(a.monitorsWanted, a.deskMonitors);
  const newMonitors = a.monitorsWanted - kept;
  // New monitors have a dock built in. A laptop that must also reach monitors already at the desk
  // needs a dock, and a Mac always does then.
  const useDock = formFactor === "LAPTOP" && kept > 0 && (newMonitors === 0 || platform === "MAC");
  return {
    computer,
    formFactor,
    platform,
    newComputer: a.deskComputer === null,
    kept,
    newMonitors,
    useDock,
    needDock: useDock && !a.deskDock,
    kbmWanted: a.deskKbm ? "NONE" : a.kbm,
  };
}

type Wanted = { code: string; quantity: number; reason: string };

function rules(a: Answers, d: Derived): { picks: Wanted[]; notes: string[]; approvals: string[] } {
  const picks: Wanted[] = [];
  const notes: string[] = [];
  const approvals: string[] = [];
  // One catalog row per webshop product, so two rules can want the same one: one line, quantities added.
  const add = (code: string, reason: string, quantity = 1) => {
    const same = picks.find((p) => p.code === code);
    if (same) {
      same.quantity += quantity;
      same.reason += ` ${reason}`;
    } else picks.push({ code, reason, quantity });
  };
  const mac = d.platform === "MAC";
  const pc = !mac;

  // Computer
  if (d.newComputer) {
    if (d.computer === "PC_DESKTOP") add("PC_DESKTOP", "Ny stationær computer til medarbejderen.");
    else if (pc) add(a.pcModel!, "Ny bærbar til medarbejderen.");
    else {
      add(a.macModel!, "Ny MacBook, godkendt af afdelingsleder.");
      // The Neo charges over USB-C (cable in the box) and has no MagSafe port.
      if (a.macModel !== "MAC_NEO13") add("MAC_MAGSAFE", "Strømkabel til MacBook'ens MagSafe-stik.");
      if (a.macModel === "MAC_NEO13") add("MAC_CHARGER_30W", "Oplader til MacBook Neo; USB-C-kablet følger med.");
      else if (a.macModel === "MAC_AIR13") add("MAC_CHARGER_30W", "Oplader til MacBook Air (30W).");
      else add("MAC_CHARGER_70W", "Oplader til MacBook Pro (70W).");
      approvals.push(MAC_APPROVAL);
    }
  }

  // Monitors and dock
  if (d.newMonitors > 0) {
    const total = a.monitorsWanted === d.newMonitors ? "" : `, så der bliver ${a.monitorsWanted} i alt`;
    const what = d.newMonitors === 1 ? "Ny skærm" : "Nye skærme";
    const dock = d.newMonitors === 1 ? "Den har" : "De har hver";
    add(`MON_${a.monitorSize}`, `${what}${total}. ${dock} en dockingstation indbygget.`, d.newMonitors);
  }
  if (d.needDock) add("DOCK", "Den bærbare skal kunne nå skærmene, der allerede står ved skrivebordet.");

  // Cables
  if (d.needDock && d.kept === 1) add("DP_CABLE_2M", "Forbinder dockingstationen med skærmen ved skrivebordet.");
  if (d.needDock && d.kept === 2 && pc) add("DP_CABLE_2M", "Forbinder dockingstationen med de to skærme ved skrivebordet.", 2);
  if (d.needDock && d.kept === 2 && mac) add("DP_CABLE_2M", "Forbinder dockingstationen med den ene skærm ved skrivebordet.");
  if (mac && d.useDock && d.kept === 2) {
    add("MAC_HDMI_ADAPTER", "En Mac viser kun én skærm gennem dockingstationen; den anden skærm tilsluttes direkte.");
    add("HDMI_CABLE_2M", "Fra adapteren til den anden skærm ved skrivebordet.");
  }
  const new34 = a.monitorSize === "34";
  if (d.formFactor === "LAPTOP" && pc && new34 && a.monitorsWanted === 2) {
    add("HDMI_CABLE_2M", "34\"-skærmen leveres kun med USB-C-kabel; den anden skærm tilsluttes med HDMI.");
  }
  if (d.formFactor === "DESKTOP" && pc && new34) {
    add("DP_CABLE_2M", "Den stationære tilsluttes 34\"-skærmen med DisplayPort; skærmen leveres kun med USB-C-kabel.");
    if (d.newMonitors === 2) add("HDMI_CABLE_2M", "Kabel til den anden 34\"-skærm.");
  }

  // Keyboard and mouse
  const english = a.layout === "EN";
  if (d.kbmWanted === "STANDARD" && pc) add(english ? "KBM_STD_PC_EN" : "KBM_STD_PC", `Tastatur og mus (${english ? "engelsk" : "dansk"}).`);
  if (d.kbmWanted === "STANDARD" && mac) {
    add(english ? "KB_STD_MAC_EN" : "KB_STD_MAC", `Tastatur til Mac (${english ? "engelsk" : "dansk"}).`);
    add("MOUSE_MAC", "Mus til Mac.");
  }
  if (d.kbmWanted === "MOUSE") add(pc ? "MOUSE_PC" : "MOUSE_MAC", "Kun mus, som ønsket.");

  // An empty desk: the new equipment needs sockets.
  if (a.powerStrip) add("POWER_STRIP", "Forlængerledning til skrivebordet, så der er stik nok til computer og skærme.");

  // Notes for the secretary
  if (mac && d.newMonitors === 2) {
    notes.push("Mac med 2 skærme: tilslut hver skærm med sit eget USB-C-kabel (følger med skærmene). En Mac kan ikke vise to forskellige skærme gennem en dockingstation eller ved at kæde skærmene.");
  }
  if (mac && d.useDock && d.kept === 2) {
    notes.push("Mac med 2 eksisterende skærme: tilslut den ene gennem dockingstationen og den anden direkte til Mac'en med USB-C–HDMI-adapteren og HDMI-kablet på listen.");
  }
  if (d.newComputer && d.computer === "PC_DESKTOP" && d.kbmWanted === "NONE" && !a.deskKbm) {
    notes.push("Der er bestilt en stationær computer uden tastatur og mus – tjek at skrivebordet har dem.");
  }
  if (d.newComputer && d.computer === "PC_DESKTOP" && a.monitorsWanted === 0) {
    notes.push("Der er bestilt en stationær computer uden skærm – tjek at skrivebordet har en.");
  }
  if (d.formFactor === "LAPTOP" && pc && d.newMonitors > 0) {
    notes.push("Ingen separat dockingstation nødvendig – den nye skærm har en indbygget. Tilslut den bærbare til den nye skærm med USB-C-kablet.");
  }

  return { picks, notes, approvals };
}

/** The shopping list for complete answers (see `completeAnswers`), priced from the catalog. */
export function buildShoppingList(a: Answers, catalog: CatalogEntry[]): ShoppingList {
  const derived = deriveValues(a);
  const { picks, notes, approvals } = rules(a, derived);
  const lines = picks.map(({ code, quantity, reason }): Line => {
    const item = catalog.find((c) => c.code === code && c.active);
    const unitPriceOre = item?.unitPriceOre ?? 0;
    return {
      code,
      webshopName: item?.webshopName ?? code,
      option: item?.option ?? null,
      included: item?.included ?? null,
      quantity,
      unitPriceOre,
      lineTotalOre: unitPriceOre * quantity,
      reason,
      available: !!item,
    };
  });
  for (const { code } of picks) {
    if (catalog.find((c) => c.code === code && c.active)?.noDeliveryDate) notes.push(`${ORG.itDepartment} har i øjeblikket ingen leveringsdato på ${productLabel(code, catalog)}.`);
  }
  const totalOre = lines.reduce((sum, l) => sum + l.lineTotalOre, 0);
  return { lines, notes, approvals, totalOre, derived };
}

/** The short name secretaries know ("MacBook Air 13" M5"), else the shop's name. */
export function productLabel(code: string, catalog: CatalogEntry[]): string {
  return (MAC_MODEL_LABEL as Record<string, string>)[code] ?? (PC_MODEL_LABEL as Record<string, string>)[code] ?? catalog.find((c) => c.code === code)?.webshopName ?? code;
}

/** "1.035 kr." — prices are whole øre; shown in kroner. */
export function formatKr(ore: number): string {
  const kr = ore / 100;
  return `${kr.toLocaleString("da-DK", { minimumFractionDigits: Number.isInteger(kr) ? 0 : 2, maximumFractionDigits: 2 })} kr.`;
}
