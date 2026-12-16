import { describe, expect, it } from "vitest";
import { zonedToUtc } from "@/lib/datetime";
import { lateCatering } from "./warnings";

const now = zonedToUtc("2027-03-10", "10:00");
const event = (date: string, extra: Partial<Parameters<typeof lateCatering>[0]> = {}) => ({
  startsAt: zonedToUtc(date, "14:00"),
  coffee: true,
  food: [] as string[],
  drinks: [] as string[],
  ...extra,
});

describe("lateCatering", () => {
  it("warns when catering is set and the event is less than a week away", () => {
    expect(lateCatering(event("2027-03-10"), now)).toBe(true);
    expect(lateCatering(event("2027-03-16"), now)).toBe(true);
  });

  it("is quiet a week or more ahead", () => {
    expect(lateCatering(event("2027-03-17"), now)).toBe(false);
  });

  it("is quiet without catering, and when the organiser brings the drinks", () => {
    expect(lateCatering(event("2027-03-12", { coffee: false }), now)).toBe(false);
    expect(lateCatering(event("2027-03-12", { coffee: false, drinks: ["VIN"], drinksBy: "ARRANGOER" }), now)).toBe(false);
    expect(lateCatering(event("2027-03-12", { coffee: false, drinks: ["VIN"], drinksBy: "SEKRETARIAT" }), now)).toBe(true);
    expect(lateCatering(event("2027-03-12", { coffee: false, food: ["KAGE"] }), now)).toBe(true);
  });

  it("is quiet once the event has started", () => {
    expect(lateCatering(event("2027-03-09"), now)).toBe(false);
    expect(lateCatering({ ...event("2027-03-10"), startsAt: zonedToUtc("2027-03-10", "09:00") }, now)).toBe(false);
  });

  it("counts Copenhagen dates: just after midnight is already the next day", () => {
    // 23:30 UTC on 16 March is 00:30 on 17 March in Copenhagen: seven days after the 10th, so no warning.
    const late = { ...event("2027-03-17"), startsAt: new Date("2027-03-16T23:30:00Z") };
    expect(lateCatering(late, now)).toBe(false);
  });
});
