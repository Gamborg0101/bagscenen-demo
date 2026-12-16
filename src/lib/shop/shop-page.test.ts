import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// The parser is plain JavaScript (no build step); evaluate the very file the price check runs in the shop tab.
type Page = { productId: string; action: string; formKey: string | null; priceOre: number | null; options: { label: string; attributeId: string; optionId: string; priceOre: number | null }[] };
type Shop = {
  parseProductPage(html: string): Page | null;
  priceFor(page: Page | null, option: string | null): { found: boolean; priceOre: number | null; optionFound: boolean | null };
};
const sandbox: { BagscenenShop?: Shop } = {};
new Function("globalThis", readFileSync(path.join(process.cwd(), "scripts/price-check/shop-page.js"), "utf8"))(sandbox);
const shop = sandbox.BagscenenShop!;

// Trimmed from the webshop's real product pages (2026-12-15): the add-to-cart form, the product's price, a
// related product's price further down, and the configurable product's data. The form key is made up.
const form = (id: string) => `<form data-product-sku="X1" action="https://shop.example/checkout/cart/add/uenc/aHR0cA~~/product/${id}/" method="post" id="product_addtocart_form">
  <input type="hidden" name="product" value="${id}" />
  <input type="hidden" name="selected_configurable_option" value="" />
  <input type="hidden" name="item" value="${id}" />
  <input name="form_key" type="hidden" value="TESTFORMKEY00000" />
  <div class="box-tocart"><!-- <input type="datetime-local" name="deliveryDate" /> --></div>
</form>`;
const price = (id: string, kr: number) => `<span id="product-price-${id}" data-price-amount="${kr}" data-price-type="finalPrice" class="price-wrapper "><span class="price">${kr},00 kr.</span></span>`;

const simple = `<html><body><div class="product-info-price"><div class="price-box" itemprop="offers" itemscope itemtype="http://schema.org/Offer">${price("7951", 1035)}</div></div>
${form("7951")}<div class="related">${price("8005", 409)}</div></body></html>`;

const configurable = `<html><body><span class="price-label">Fra</span>${price("8440", 5005)}${form("8440")}
<script type="text/x-magento-init">{ "#product_addtocart_form": { "configurable": { "spConfig": {"attributes":{"190":{"id":"190","code":"it_lagringsplads","label":"Lagringsplads","options":[{"id":"5599","label":"256GB","products":["8601"]},{"id":"5600","label":"512GB","products":["8602"]}]}},"template":"<%- data.price %> kr.","optionPrices":{"8601":{"finalPrice":{"amount":5005}},"8602":{"finalPrice":{"amount":5700}}},"productId":"8440"}, "gallerySwitchStrategy": "prepend" } } }</script></body></html>`;

describe("the shop helper's page parser (scripts/price-check/shop-page.js)", () => {
  it("reads a simple product: its own price, not a related product's", () => {
    const page = shop.parseProductPage(simple)!;
    expect(page).toMatchObject({ productId: "7951", formKey: "TESTFORMKEY00000", priceOre: 103_500, options: [] });
    expect(page.action).toBe("https://shop.example/checkout/cart/add/uenc/aHR0cA~~/product/7951/");
    expect(shop.priceFor(page, null)).toEqual({ found: true, priceOre: 103_500, optionFound: null });
  });

  it("reads the options of a configurable product, each with its own price", () => {
    const page = shop.parseProductPage(configurable)!;
    expect(page.options).toEqual([
      { label: "Lagringsplads: 256GB", attributeId: "190", optionId: "5599", priceOre: 500_500 },
      { label: "Lagringsplads: 512GB", attributeId: "190", optionId: "5600", priceOre: 570_000 },
    ]);
    expect(shop.priceFor(page, "Lagringsplads: 512GB")).toEqual({ found: true, priceOre: 570_000, optionFound: true });
    expect(shop.priceFor(page, "Lagringsplads: 1TB")).toEqual({ found: true, priceOre: null, optionFound: false });
  });

  it("says a page isn't a product (e.g. the login page) instead of guessing", () => {
    expect(shop.parseProductPage("<html><form class=\"form-login\"><input type=\"password\"></form></html>")).toBeNull();
    expect(shop.priceFor(null, null)).toEqual({ found: false, priceOre: null, optionFound: null });
  });
});
