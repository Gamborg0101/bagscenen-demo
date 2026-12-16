import type { Answers, Computer, Kbm, MacModel, MonitorSize, PcModel } from "./answers";
import type { Derived } from "./shopping-list";

export const COMPUTER_LABEL: Record<Computer, string> = {
  PC_LAPTOP: "Windows-bærbar",
  PC_DESKTOP: "Windows stationær",
  MACBOOK: "MacBook",
};

export const PC_MODEL_LABEL: Record<PcModel, string> = {
  PC_STD14: 'Standard 14"',
  PC_STD16: 'Standard 16" med numerisk tastatur',
  PC_PERF14: 'Performance 14"',
  PC_PERF16: 'Performance 16" med numerisk tastatur',
};

export const MAC_MODEL_LABEL: Record<MacModel, string> = {
  MAC_NEO13: 'MacBook Neo 13"',
  MAC_AIR13: 'MacBook Air 13" M5',
  MAC_PRO14: 'MacBook Pro 14" M6',
  MAC_PRO14_PRO: 'MacBook Pro 14" M5 Pro',
};

export const MONITOR_SIZE_LABEL: Record<MonitorSize, string> = { "24": '24"', "27": '27"', "34": '34" (bred, buet)' };

export const KBM_LABEL: Record<Kbm, string> = { NONE: "Nej", STANDARD: "Tastatur og mus", MOUSE: "Kun mus" };

/** "MacBook Pro 14" M5 (ny)", "Windows-bærbar (ved skrivebordet)". */
export function computerText(a: Answers, d: Derived): string {
  if (!d.newComputer) return `${COMPUTER_LABEL[d.computer]} (ved skrivebordet)`;
  if (a.macModel && d.platform === "MAC") return `${MAC_MODEL_LABEL[a.macModel]} (ny)`;
  if (a.pcModel) return `${COMPUTER_LABEL.PC_LAPTOP} ${PC_MODEL_LABEL[a.pcModel]} (ny)`;
  return `${COMPUTER_LABEL[d.computer]} (ny)`;
}

/** "Ved skrivebordet: MacBook, 1 skærm, ingen dockingstation, tastatur og mus." */
export function deskText(a: Answers): string {
  const parts = [
    a.deskComputer ? COMPUTER_LABEL[a.deskComputer] : "ingen computer",
    a.deskMonitors === 0 ? "ingen skærme" : a.deskMonitors === 1 ? "1 skærm" : "2 skærme",
    a.deskDock ? "dockingstation" : "ingen dockingstation",
    a.deskKbm ? "tastatur og mus" : "intet tastatur og mus",
  ];
  return parts.join(", ");
}

/** "HP Elitebook 8 … (Charger included)": the product as a secretary looks for it, with what comes in the box. */
export function productText(l: { webshopName: string; included?: string | null }): string {
  return l.included ? `${l.webshopName} (${l.included})` : l.webshopName;
}
