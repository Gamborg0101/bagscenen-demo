import { describe, expect, it } from "vitest";
import { applyReport } from "./report";

const items = [
  { id: "a", code: "DOCK", option: null, unitPriceOre: 70_500, helperFlag: "old flag" },
  { id: "b", code: "DP_CABLE_2M", option: "Length: 2M", unitPriceOre: 2_000, helperFlag: null },
  { id: "c", code: "MON_27", option: null, unitPriceOre: 137_900, helperFlag: null },
];
const report = (rows: { code: string; found?: boolean; priceOre: number | null; optionFound?: boolean | null }[]) => ({
  items: rows.map((r) => ({ found: true, optionFound: null, ...r })),
});

describe("applyReport", () => {
  it("applies small price changes, marks them checked and clears an old flag", () => {
    const r = applyReport(items, report([{ code: "DOCK", priceOre: 72_000 }, { code: "MON_27", priceOre: 137_900 }]));
    expect(r.updates).toEqual([
      { id: "a", code: "DOCK", unitPriceOre: 72_000, priceChecked: true, helperFlag: null },
      { id: "c", code: "MON_27", unitPriceOre: 137_900, priceChecked: true, helperFlag: null },
    ]);
    expect(r).toMatchObject({ changed: 1, flagged: 0 });
  });

  it("flags a change over 30% for ADMIN instead of applying it", () => {
    const r = applyReport(items, report([{ code: "MON_27", priceOre: 199_900 }]));
    expect(r.updates).toEqual([{ id: "c", code: "MON_27", priceChecked: false, helperFlag: "Prisen i webshoppen er 1.999 kr. (her 1.379 kr.). Tjek den, og gem." }]);
    expect(r).toMatchObject({ changed: 0, flagged: 1 });
  });

  it("flags a missing product, a missing option and an unreadable price", () => {
    const r = applyReport(
      items,
      report([
        { code: "DOCK", found: false, priceOre: null },
        { code: "DP_CABLE_2M", priceOre: null, optionFound: false },
        { code: "MON_27", priceOre: null },
      ]),
    );
    expect(r.updates.map((u) => u.helperFlag)).toEqual([
      "Produktsiden findes ikke længere i webshoppen.",
      'Valget "Length: 2M" findes ikke længere i webshoppen.',
      "Hjælperen kunne ikke læse prisen.",
    ]);
  });

  it("ignores codes that aren't in the catalog", () => {
    expect(applyReport(items, report([{ code: "NOPE", priceOre: 100 }])).updates).toEqual([]);
  });
});
