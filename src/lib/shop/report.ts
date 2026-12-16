// What a price report from the price check (scripts/price-check.sh) changes in the catalog. Pure; tested in report.test.ts.
import { z } from "zod";
import { formatKr } from "@/lib/orders/shopping-list";

/** A price that moves more than this is flagged for ADMIN instead of applied. */
export const MAX_AUTO_CHANGE = 0.3;

export const reportSchema = z.object({
  items: z
    .array(
      z.object({
        code: z.string().min(1).max(40),
        found: z.boolean(),
        priceOre: z.number().int().positive().max(100_000_000).nullable(),
        optionFound: z.boolean().nullable(),
      }),
    )
    .max(500),
});
export type PriceReport = z.infer<typeof reportSchema>;

type Item = { id: string; code: string; option: string | null; unitPriceOre: number; helperFlag: string | null };
export type ItemUpdate = { id: string; code: string; unitPriceOre?: number; priceChecked: boolean; helperFlag: string | null };

/** One update per catalog item the report mentions; items it doesn't mention are left alone. */
export function applyReport(items: Item[], report: PriceReport): { updates: ItemUpdate[]; changed: number; flagged: number } {
  const updates: ItemUpdate[] = [];
  for (const r of report.items) {
    const item = items.find((i) => i.code === r.code);
    if (!item) continue;
    const flag = (helperFlag: string) => updates.push({ id: item.id, code: item.code, priceChecked: false, helperFlag });
    if (!r.found) flag("Produktsiden findes ikke længere i webshoppen.");
    else if (item.option && r.optionFound === false) flag(`Valget "${item.option}" findes ikke længere i webshoppen.`);
    else if (r.priceOre === null) flag("Hjælperen kunne ikke læse prisen.");
    else if (Math.abs(r.priceOre - item.unitPriceOre) > item.unitPriceOre * MAX_AUTO_CHANGE) {
      flag(`Prisen i webshoppen er ${formatKr(r.priceOre)} (her ${formatKr(item.unitPriceOre)}). Tjek den, og gem.`);
    } else {
      updates.push({ id: item.id, code: item.code, unitPriceOre: r.priceOre, priceChecked: true, helperFlag: null });
    }
  }
  return {
    updates,
    changed: updates.filter((u) => u.unitPriceOre !== undefined && u.unitPriceOre !== items.find((i) => i.id === u.id)!.unitPriceOre).length,
    flagged: updates.filter((u) => u.helperFlag).length,
  };
}
