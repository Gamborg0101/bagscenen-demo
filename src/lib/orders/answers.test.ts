import { afterEach, describe, expect, it, vi } from "vitest";
import { ORG } from "@/lib/org";
import { RETENTION } from "@/lib/retention-periods";
import { emptyAnswers, missingForReady, orderFormSchema } from "./answers";

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const form = (patch: Record<string, string> = {}) => ({
  employeeName: "Ny Medarbejder",
  employeeId: ORG.employeeIdExample,
  employeeEmail: "",
  department: "Institut for Prøver",
  startDate: day(30),
  comments: "",
  answers: emptyAnswers,
  ...patch,
});
const errorAt = (field: string, patch: Record<string, string>) =>
  orderFormSchema.safeParse(form(patch)).error?.issues.find((i) => i.path[0] === field)?.message;

describe("saving a draft", () => {
  it("needs only the name; empty or blank fields are stored as not filled in", () => {
    const parsed = orderFormSchema.parse(form({ employeeId: "", employeeEmail: " ", department: "  ", startDate: "" }));
    expect(parsed).toMatchObject({ employeeId: null, employeeEmail: null, department: null, startDate: null });
    expect(errorAt("employeeName", { employeeName: " " })).toBe("Skriv medarbejderens navn");
  });

  it("still checks what is filled in", () => {
    expect(errorAt("employeeId", { employeeId: "forkert" })).toContain(ORG.employeeIdLabel);
    expect(errorAt("employeeEmail", { employeeEmail: "ikke-en-mail" })).toBe("Ugyldig e-mail");
  });
});

describe("order start date", () => {
  it(`accepts a real date from ${RETENTION.staleOrderDays} days back to two years ahead`, () => {
    for (const d of [day(0), day(-RETENTION.staleOrderDays + 1), day(700)]) expect(errorAt("startDate", { startDate: d })).toBeUndefined();
  });

  it("refuses impossible dates in Danish instead of failing on save", () => {
    expect(errorAt("startDate", { startDate: "2027-02-31" })).toBe("Datoen findes ikke");
  });

  // An open order is closed a while after the start date, so the date can't be far off in either direction.
  it("refuses dates far away", () => {
    expect(errorAt("startDate", { startDate: "9999-01-01" })).toMatch(/to år frem/);
    expect(errorAt("startDate", { startDate: day(-RETENTION.staleOrderDays - 2) })).toMatch(/dage tilbage/);
  });

  describe("just after midnight in Copenhagen", () => {
    afterEach(() => vi.useRealTimers());

    it("counts from the Copenhagen date, not the UTC date (still yesterday)", () => {
      vi.useFakeTimers({ now: new Date("2026-12-14T23:30:00Z") }); // 00:30 on 15 December in Copenhagen
      const earliest = new Date(Date.UTC(2026, 11, 15 - RETENTION.staleOrderDays)).toISOString().slice(0, 10);
      const dayBefore = new Date(Date.UTC(2026, 11, 14 - RETENTION.staleOrderDays)).toISOString().slice(0, 10);
      expect(errorAt("startDate", { startDate: earliest })).toBeUndefined();
      expect(errorAt("startDate", { startDate: dayBefore })).toMatch(/dage tilbage/);
      // 2 × 366 days after 15 December 2026 is 16 December 2028.
      expect(errorAt("startDate", { startDate: "2028-12-16" })).toBeUndefined();
      expect(errorAt("startDate", { startDate: "2028-12-17" })).toMatch(/to år frem/);
    });
  });
});

describe("missingForReady", () => {
  const ready = { employeeId: ORG.employeeIdExample, department: "Institut", startDate: day(30), derived: { newComputer: true } };

  it("is empty for a complete order", () => {
    expect(missingForReady(ready)).toEqual([]);
  });

  it("lists every missing field and unanswered questions", () => {
    expect(missingForReady({ employeeId: null, department: null, startDate: null, derived: null })).toEqual([
      ORG.employeeIdLabel,
      "Institut / afdeling",
      "Startdato",
      "Svar på alle spørgsmålene om computer og skrivebord",
    ]);
  });
});
