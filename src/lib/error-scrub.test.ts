import { describe, expect, it } from "vitest";
import { errorKind, scrubMessage } from "./error-scrub";

describe("scrubMessage", () => {
  it("keeps the first line only, short", () => {
    expect(scrubMessage("\nBoom\n    at foo (bar.js:1:2)")).toBe("Boom");
    expect(scrubMessage("x".repeat(1000))).toHaveLength(300);
  });

  it("removes what could be personal data or ids", () => {
    expect(scrubMessage("No user ny.medarbejder@example.org")).toBe("No user [e-mail]");
    expect(scrubMessage("Order cabc123def456ghi789jkl0mn not found")).toBe("Order [id] not found");
    expect(scrubMessage('Value "Ny Medarbejder" too long for `name`')).toBe("Value […] too long for […]");
    expect(scrubMessage("Phone 12345678 invalid")).toBe("Phone [tal] invalid");
  });
});

describe("errorKind", () => {
  it("passes the known kinds and folds the rest", () => {
    expect(errorKind("action")).toBe("action");
    expect(errorKind("weird")).toBe("other");
  });
});
