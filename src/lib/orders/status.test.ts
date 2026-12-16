import { describe, expect, it } from "vitest";
import { isClosed, nextStatuses } from "./status";

describe("order status", () => {
  it("goes draft → ready → ordered → delivered", () => {
    expect(nextStatuses("DRAFT")).toContain("SUBMITTED");
    expect(nextStatuses("SUBMITTED")).toContain("ORDERED");
    expect(nextStatuses("ORDERED")).toContain("DELIVERED");
  });

  it("can be cancelled until it is delivered", () => {
    for (const s of ["DRAFT", "SUBMITTED", "ORDERED"] as const) expect(nextStatuses(s)).toContain("CANCELLED");
  });

  it("can go back to a draft for changes only before it is ordered", () => {
    expect(nextStatuses("SUBMITTED")).toContain("DRAFT");
    expect(nextStatuses("ORDERED")).not.toContain("DRAFT");
  });

  it("is final once delivered, cancelled or closed by retention", () => {
    for (const s of ["DELIVERED", "CANCELLED", "CLOSED"] as const) {
      expect(nextStatuses(s)).toEqual([]);
      expect(isClosed(s)).toBe(true);
    }
    expect(isClosed("ORDERED")).toBe(false);
  });

  it("never offers CLOSED: only retention sets it", () => {
    for (const s of ["DRAFT", "SUBMITTED", "ORDERED"] as const) expect(nextStatuses(s)).not.toContain("CLOSED");
  });
});
