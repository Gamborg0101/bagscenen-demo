import { describe, expect, it } from "vitest";
import { emptySecEvent, type SecEventFormInput } from "./form";
import { mergeFields, mergeSecEvent } from "./merge";

const original = { title: "Forsvar", guests: 40, food: ["KAGE"], coffee: true };

describe("mergeFields", () => {
  it("keeps someone else's change to a field I didn't touch", () => {
    const { merged, conflicts } = mergeFields(original, { ...original, title: "Nyt navn" }, { ...original, guests: 60 });
    expect(conflicts).toEqual([]);
    expect(merged).toEqual({ ...original, title: "Nyt navn", guests: 60 });
  });

  it("applies my change when nobody else changed the field", () => {
    expect(mergeFields(original, { ...original, coffee: false }, original)).toEqual({ merged: { ...original, coffee: false }, conflicts: [], theirs: [] });
  });

  it("is a conflict when we both changed the same field differently, and shows the saved value", () => {
    const { merged, conflicts } = mergeFields(original, { ...original, guests: 50, title: "Mit" }, { ...original, guests: 60 });
    expect(conflicts).toEqual(["guests"]);
    expect(merged.guests).toBe(60);
    expect(merged.title).toBe("Mit"); // my other change is kept for the next try
  });

  it("is no conflict when we made the same change", () => {
    expect(mergeFields(original, { ...original, guests: 60 }, { ...original, guests: 60 }).conflicts).toEqual([]);
  });

  it("compares lists by value", () => {
    const { merged, conflicts } = mergeFields(original, { ...original, food: ["KAGE", "FRUGT"] }, { ...original, food: ["KAGE"] });
    expect(conflicts).toEqual([]);
    expect(merged.food).toEqual(["KAGE", "FRUGT"]);
    expect(mergeFields(original, { ...original, food: [] }, { ...original, food: ["FRUGT"] }).conflicts).toEqual(["food"]);
  });
});

describe("mergeFields: lists and groups", () => {
  it("compares lists as sets", () => {
    const { conflicts, theirs } = mergeFields(original, { ...original, food: ["KAGE"] }, { ...original, food: ["KAGE"] });
    expect(conflicts).toEqual([]);
    expect(theirs).toEqual([]);
    expect(mergeFields({ ...original, food: ["KAGE", "FRUGT"] }, { ...original, food: ["FRUGT", "KAGE"] }, { ...original, food: ["KAGE", "FRUGT"] }).conflicts).toEqual([]);
  });

  it("lists the fields only someone else changed", () => {
    expect(mergeFields(original, { ...original, title: "Nyt" }, { ...original, guests: 60 }).theirs).toEqual(["guests"]);
  });

  const t = { date: "2027-03-01", startTime: "10:00", endTime: "12:00", place: "A" };
  const groups = [["date", "startTime", "endTime"]] as const;

  it("treats a group as one field: my start and their date conflict", () => {
    const { merged, conflicts } = mergeFields(t, { ...t, startTime: "13:00" }, { ...t, date: "2027-03-02" }, groups);
    expect(conflicts.sort()).toEqual(["date", "startTime"]);
    expect(merged).toEqual({ ...t, date: "2027-03-02" });
  });

  it("takes the whole group from the side that changed it", () => {
    const { merged, conflicts, theirs } = mergeFields(t, { ...t, place: "B" }, { ...t, date: "2027-03-02", startTime: "09:00" }, groups);
    expect(conflicts).toEqual([]);
    expect(merged).toEqual({ ...t, place: "B", date: "2027-03-02", startTime: "09:00" });
    expect(theirs.sort()).toEqual(["date", "startTime"]);
    expect(mergeFields(t, { ...t, endTime: "14:00" }, { ...t, place: "B" }, groups).merged).toEqual({ ...t, endTime: "14:00", place: "B" });
  });
});

describe("mergeSecEvent", () => {
  const base: SecEventFormInput = { ...emptySecEvent, title: "Forsvar", kind: "PHD_FORSVAR", date: "2027-03-01", startTime: "13:00", coffee: true, coffeeAt: "12:45" };

  it("drops a conflict on a field the merge hides (coffee turned off by someone else)", () => {
    const { merged, conflicts } = mergeSecEvent(base, { ...base, coffeeAt: "12:30" }, { ...base, coffee: false, coffeeAt: "" });
    expect(conflicts).toEqual([]);
    expect(merged.coffee).toBe(false);
  });

  it("keeps a conflict on a field that is still shown", () => {
    expect(mergeSecEvent(base, { ...base, coffeeAt: "12:30" }, { ...base, coffeeAt: "12:50" }).conflicts).toEqual(["coffeeAt"]);
  });

  it("merges date and times as one", () => {
    expect(mergeSecEvent(base, { ...base, date: "2027-03-02" }, { ...base, endTime: "15:00" }).conflicts).toEqual(["date", "endTime"]);
  });
});
