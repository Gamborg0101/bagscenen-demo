import { describe, expect, it } from "vitest";
import { kindDefaults, switchKind, withStartTime } from "./defaults";
import { emptySecEvent, secEventData, secEventFormSchema } from "./form";

describe("kindDefaults", () => {
  it("fills a PhD defence with coffee, budget, posters and a helper", () => {
    expect(kindDefaults("PHD_FORSVAR", "13:00")).toMatchObject({ coffee: true, budgetKr: 1500, posters: 8, helperSetupAt: "12:30", helperCleanup: true });
  });

  it("gives a reception drinks and a helper to set up", () => {
    expect(kindDefaults("RECEPTION", "16:00")).toMatchObject({ drinks: ["VIN", "VAND"], helperSetupAt: "15:30" });
  });

  it("leaves the set-up time empty until the start is known, and wraps past midnight", () => {
    expect(kindDefaults("PHD_FORSVAR").helperSetupAt).toBe("");
    expect(kindDefaults("FEST", "00:15").helperSetupAt).toBe("23:45");
  });

  it("has nothing for Andet or no kind", () => {
    expect(kindDefaults("ANDET")).toEqual({});
    expect(kindDefaults(null)).toEqual({});
  });
});

describe("switchKind", () => {
  it("fills an empty form with the kind's defaults", () => {
    const f = switchKind({ ...emptySecEvent, startTime: "13:00" }, "PHD_FORSVAR");
    expect(f).toMatchObject({ kind: "PHD_FORSVAR", coffee: true, budgetKr: 1500, posters: 8, helperSetupAt: "12:30" });
  });

  it("swaps one template for another, but keeps what the secretary changed", () => {
    const phd = switchKind({ ...emptySecEvent, startTime: "13:00" }, "PHD_FORSVAR");
    const edited = { ...phd, budgetKr: 2500 };
    const reception = switchKind(edited, "RECEPTION");
    expect(reception.coffee).toBe(false); // was the PhD default: replaced (reception has none)
    expect(reception.posters).toBeNull();
    expect(reception.drinks).toEqual(["VIN", "VAND"]);
    expect(reception.budgetKr).toBe(2500); // changed by hand: kept
  });

  it("keeps a default the secretary cleared, and an own value in a field the old kind left empty", () => {
    const phd = switchKind({ ...emptySecEvent, startTime: "13:00" }, "PHD_FORSVAR");
    const cleared = { ...phd, audience: null, drinks: ["OEL" as const] };
    const fest = switchKind(cleared, "FEST");
    expect(fest.audience).toBeNull(); // PhD default cleared by hand: not refilled
    expect(fest.drinks).toEqual(["OEL"]); // picked by hand where PhD has none: kept
    expect(switchKind(phd, "FEST").audience).toBe("INVITEREDE"); // untouched default: replaced
  });
});

describe("withStartTime", () => {
  it("moves the template's set-up time with the start", () => {
    const f = switchKind({ ...emptySecEvent, startTime: "13:00" }, "PHD_FORSVAR");
    expect(withStartTime(f, "14:00").helperSetupAt).toBe("13:30");
  });

  it("leaves a set-up time typed by hand alone", () => {
    const f = { ...switchKind({ ...emptySecEvent, startTime: "13:00" }, "PHD_FORSVAR"), helperSetupAt: "11:00" };
    expect(withStartTime(f, "14:00").helperSetupAt).toBe("11:00");
  });
});

describe("secEventFormSchema", () => {
  const date = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);

  it("needs a title, a kind, a date and a start time", () => {
    const r = secEventFormSchema.safeParse(emptySecEvent);
    expect(r.success).toBe(false);
    const paths = r.error!.issues.map((i) => i.path.join("."));
    expect(paths).toEqual(expect.arrayContaining(["title", "kind", "date", "startTime"]));
  });

  it("drops a coffee time without coffee, and who buys drinks without drinks", () => {
    const parsed = secEventFormSchema.parse({ ...emptySecEvent, title: "Prøve", kind: "SEMINAR", date, startTime: "10:00", endTime: "01:00", coffeeAt: "09:30", drinksBy: "ARRANGOER" });
    const data = secEventData(parsed);
    expect(data.coffeeAt).toBeNull();
    expect(data.drinksBy).toBeNull();
    expect(data.endsAt!.getTime()).toBeGreaterThan(data.startsAt.getTime()); // ends after midnight
  });

  it("refuses an impossible date", () => {
    const r = secEventFormSchema.safeParse({ ...emptySecEvent, title: "Prøve", kind: "SEMINAR", date: "2027-02-30", startTime: "10:00" });
    expect(r.success).toBe(false);
    expect(r.error!.issues.map((i) => i.path[0])).toContain("date");
  });

  it("refuses unknown food and a bad e-mail", () => {
    const r = secEventFormSchema.safeParse({ ...emptySecEvent, title: "Prøve", kind: "SEMINAR", date, startTime: "10:00", food: ["KAVIAR"], organiserEmail: "nej" });
    expect(r.success).toBe(false);
    expect(r.error!.issues.map((i) => i.path[0])).toEqual(expect.arrayContaining(["food", "organiserEmail"]));
  });
});
