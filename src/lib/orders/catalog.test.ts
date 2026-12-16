import { describe, expect, it } from "vitest";
import { parseKr, priceCheckDue, PRICE_CHECK_DAYS, recommended } from "./catalog";

describe("parseKr", () => {
  it("reads the ways people type Danish prices", () => {
    expect(parseKr("1.035")).toBe(103_500);
    expect(parseKr("1035")).toBe(103_500);
    expect(parseKr("1 035,50")).toBe(103_550);
    expect(parseKr("12.345,5 kr.")).toBe(1_234_550);
    expect(parseKr("99.5")).toBe(9_950);
  });

  it("refuses what isn't a price", () => {
    for (const bad of ["", "0", "-5", "abc", "1,2,3", "1.03.5", "9999999999"]) expect(parseKr(bad), bad).toBeNull();
  });
});

describe("priceCheckDue", () => {
  const now = new Date("2026-12-14T12:00:00Z");
  it(`is due when never checked or older than ${PRICE_CHECK_DAYS} days`, () => {
    expect(priceCheckDue(null, now)).toBe(true);
    expect(priceCheckDue(new Date(now.getTime() - (PRICE_CHECK_DAYS + 1) * 86_400_000), now)).toBe(true);
    expect(priceCheckDue(new Date(now.getTime() - 10 * 86_400_000), now)).toBe(false);
  });
});

describe("recommended", () => {
  const item = (code: string, kr: number, noDeliveryDate = false) => ({ code, unitPriceOre: kr * 100, active: true, noDeliveryDate });
  const catalog = [
    item("MAC_AIR13", 10_200),
    item("MAC_PRO14", 15_252),
    item("MAC_PRO14_PRO", 19_504),
    item("PC_STD14", 8_000),
    item("PC_STD16", 9_000),
    item("PC_PERF14", 12_000),
    item("PC_PERF16", 13_000),
    item("MON_24", 1_500),
    item("MON_27", 2_000),
    item("MON_34", 4_000),
  ];
  const without = (codes: string[], how: "inactive" | "undeliverable") =>
    catalog.map((c) => (codes.includes(c.code) ? (how === "inactive" ? { ...c, active: false } : { ...c, noDeliveryDate: true }) : c));

  it("recommends the MacBook Neo once it is in the catalog: the cheapest that can be delivered", () => {
    expect(recommended([...catalog, item("MAC_NEO13", 5_700)]).mac).toBe("MAC_NEO13");
  });

  it("takes the cheapest MacBook that can be delivered, never the Pro chip", () => {
    expect(recommended(catalog)).toMatchObject({ pc: "PC_STD14", mac: "MAC_AIR13", macNote: null, monitor: "27" });
    expect(recommended(catalog.map((c) => ({ ...c, unitPriceOre: c.code === "MAC_PRO14_PRO" ? 1 : c.unitPriceOre }))).mac).toBe("MAC_AIR13");
  });

  it("says so when the cheapest can't be delivered", () => {
    const r = recommended(catalog.map((c) => (c.code === "MAC_AIR13" ? { ...c, noDeliveryDate: true } : c)));
    expect(r.mac).toBe("MAC_PRO14");
    expect(r.macNote).toBe('MacBook Air 13" M5 kan ikke leveres lige nu, så vi anbefaler MacBook Pro 14" M6.');
  });

  it("recommends no MacBook when none can be delivered", () => {
    expect(recommended(catalog.map((c) => ({ ...c, noDeliveryDate: true }))).mac).toBeNull();
  });

  it("moves the PC recommendation down the standard list when a model can't be delivered or is retired", () => {
    expect(recommended(without(["PC_STD14"], "undeliverable")).pc).toBe("PC_STD16");
    expect(recommended(without(["PC_STD14", "PC_STD16"], "inactive")).pc).toBe("PC_PERF14");
    expect(recommended(without(["PC_STD14", "PC_STD16", "PC_PERF14", "PC_PERF16"], "undeliverable")).pc).toBeNull();
  });

  it("recommends 27\" monitors, then 24\", then 34\", whichever can be delivered", () => {
    expect(recommended(without(["MON_27"], "undeliverable")).monitor).toBe("24");
    expect(recommended(without(["MON_27", "MON_24"], "inactive")).monitor).toBe("34");
    expect(recommended(without(["MON_24", "MON_27", "MON_34"], "undeliverable")).monitor).toBeNull();
    expect(recommended([]).monitor).toBeNull();
  });
});
