// Catalog prices. The IT webshop needs a staff login, so prices are checked by hand (ADMIN, the catalog page);
// this module says when that is due and reads the prices typed in. Pure, tested in catalog.test.ts.
import { MAC_MODELS, type MacModel, type MonitorSize, type PcModel } from "./answers";
import { MAC_MODEL_LABEL } from "./labels";

/** A price not checked for this long is flagged to ADMIN. */
export const PRICE_CHECK_DAYS = 90;

export function priceCheckDue(checkedAt: Date | null, now = new Date()): boolean {
  return !checkedAt || now.getTime() - checkedAt.getTime() > PRICE_CHECK_DAYS * 86_400_000;
}

/** "1.035", "1035", "1 035,50" or "1035.50 kr." → øre; null if it isn't a sensible price. */
export function parseKr(input: string): number | null {
  let s = input.trim().replace(/\s|kr\.?$/gi, "");
  // A dot followed by exactly three digits is a thousands separator ("1.035"); otherwise it is the decimal mark.
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) s = s.replace(/\./g, "");
  s = s.replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const ore = Math.round(Number(s) * 100);
  return ore > 0 && ore <= 100_000_000 ? ore : null;
}

type Pickable = { code: string; unitPriceOre: number; active: boolean; noDeliveryDate: boolean };

/** Models never recommended, only offered under "Andre modeller". */
export const NOT_RECOMMENDED_MACS: readonly MacModel[] = ["MAC_PRO14_PRO"];

/** Standard Windows laptops and monitor sizes, best first; the first one that is active and deliverable is recommended. */
const PC_PREFERENCE: readonly PcModel[] = ["PC_STD14", "PC_STD16", "PC_PERF14", "PC_PERF16"];
const MONITOR_PREFERENCE: readonly MonitorSize[] = ["27", "24", "34"];

/**
 * What the form marks "Anbefalet": the standard choices, so a secretary who doesn't know the models can
 * just take them. The Mac is the cheapest one that can be delivered; `macNote` says why when the cheapest can't.
 * The PC and monitor are the first preferred ones that can be delivered. Null when nothing can be.
 */
export function recommended(catalog: Pickable[]): {
  pc: PcModel | null;
  mac: MacModel | null;
  macNote: string | null;
  monitor: MonitorSize | null;
} {
  const deliverable = (code: string) => catalog.some((c) => c.code === code && c.active && !c.noDeliveryDate);
  const pc = PC_PREFERENCE.find((m) => deliverable(m)) ?? null;
  const monitor = MONITOR_PREFERENCE.find((s) => deliverable(`MON_${s}`)) ?? null;
  const macs = MAC_MODELS.filter((m) => !NOT_RECOMMENDED_MACS.includes(m))
    .map((code) => catalog.find((c) => c.code === code && c.active))
    .filter((c): c is Pickable => Boolean(c))
    .sort((a, b) => a.unitPriceOre - b.unitPriceOre);
  const mac = macs.find((c) => !c.noDeliveryDate) ?? null;
  const cheapest = macs[0];
  const macNote =
    mac && cheapest && cheapest.code !== mac.code
      ? `${MAC_MODEL_LABEL[cheapest.code as MacModel]} kan ikke leveres lige nu, så vi anbefaler ${MAC_MODEL_LABEL[mac.code as MacModel]}.`
      : null;
  return { pc, mac: (mac?.code as MacModel) ?? null, macNote, monitor };
}
