import { describe, expect, it } from "vitest";
import { basketProgressText, shopProductUrl } from "./basket";

describe("shopProductUrl", () => {
  it("joins the base URL and the product path with one slash", () => {
    expect(shopProductUrl("https://shop.example", "/hp-dock")).toBe("https://shop.example/hp-dock");
    expect(shopProductUrl("https://shop.example/", "hp-dock")).toBe("https://shop.example/hp-dock");
  });

  it("is null without a path", () => {
    expect(shopProductUrl("https://shop.example", null)).toBeNull();
    expect(shopProductUrl("https://shop.example", "")).toBeNull();
  });
});

describe("basketProgressText", () => {
  it("counts the lines in the basket", () => {
    expect(basketProgressText(3, 7)).toBe("3 af 7 lagt i kurven");
    expect(basketProgressText(0, 2)).toBe("0 af 2 lagt i kurven");
  });

  it("reminds to finish the purchase once everything is in", () => {
    expect(basketProgressText(7, 7)).toMatch(/^Alt er i kurven\./);
  });
});
