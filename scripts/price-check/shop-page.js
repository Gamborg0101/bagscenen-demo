// Reads the webshop's product pages (Magento). Plain JavaScript without a build step: the price check
// (scripts/price-check.sh) runs it in a logged-in shop tab, and the unit tests (src/lib/shop/shop-page.test.ts)
// evaluate this same file.
// Works on the raw HTML text, so it needs no DOM. Never guesses: anything it can't find is reported as missing.
(function (root) {
  /** The JSON object that starts at `from` (the first "{" at or after it), by brace matching outside strings. */
  function jsonObjectAt(text, from) {
    const start = text.indexOf("{", from);
    if (start < 0) return null;
    let depth = 0;
    let inString = false;
    for (let i = start; i < text.length; i++) {
      const ch = text[i];
      if (inString) {
        if (ch === "\\") i++;
        else if (ch === '"') inString = false;
      } else if (ch === '"') inString = true;
      else if (ch === "{") depth++;
      else if (ch === "}" && --depth === 0) {
        try {
          return JSON.parse(text.slice(start, i + 1));
        } catch {
          return null;
        }
      }
    }
    return null;
  }

  /** The value of attribute `name` inside the tag that contains position `at`. */
  function attrInTag(html, at, name) {
    const open = html.lastIndexOf("<", at);
    const close = html.indexOf(">", at);
    if (open < 0 || close < 0) return null;
    const tag = html.slice(open, close);
    const key = ` ${name}="`;
    const i = tag.indexOf(key);
    if (i < 0) return null;
    const end = tag.indexOf('"', i + key.length);
    return end < 0 ? null : decode(tag.slice(i + key.length, end));
  }

  function decode(s) {
    return s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
  }

  /** The hidden input `name` inside the add-to-cart form. */
  function formInput(form, name) {
    const i = form.indexOf(`name="${name}"`);
    return i < 0 ? null : attrInTag(form, i, "value");
  }

  const toOre = (amount) => (typeof amount === "number" && amount > 0 ? Math.round(amount * 100) : null);

  /**
   * A product page → { productId, action, formKey, priceOre, options } or null when it isn't a product page
   * (e.g. the login page). `options` lists every choice as "Attribute: Option" with its price and the
   * fields the add-to-cart form needs.
   */
  function parseProductPage(html) {
    const formAt = html.indexOf('id="product_addtocart_form"');
    if (formAt < 0) return null;
    const formStart = html.lastIndexOf("<form", formAt);
    const formEnd = html.indexOf("</form>", formAt);
    if (formStart < 0 || formEnd < 0) return null;
    const form = html.slice(formStart, formEnd);
    const productId = formInput(form, "product");
    const action = attrInTag(html, formAt, "action");
    if (!productId || !action) return null;

    // The product's own price (related products further down have their own "product-price-<id>").
    const priceAt = html.indexOf(`id="product-price-${productId}"`);
    const amount = priceAt < 0 ? null : attrInTag(html, priceAt, "data-price-amount");
    const options = [];
    const configAt = html.indexOf('"spConfig"');
    if (configAt >= 0) {
      const config = jsonObjectAt(html, configAt + '"spConfig"'.length);
      if (!config || !config.attributes) return null;
      for (const attribute of Object.values(config.attributes)) {
        for (const option of attribute.options || []) {
          const child = (option.products || [])[0];
          const price = child && config.optionPrices && config.optionPrices[child];
          options.push({
            label: `${attribute.label}: ${option.label}`,
            attributeId: String(attribute.id),
            optionId: String(option.id),
            priceOre: toOre(price && price.finalPrice && price.finalPrice.amount),
          });
        }
      }
    }
    return { productId, action: decode(action), formKey: formInput(form, "form_key"), priceOre: toOre(amount === null ? null : Number(amount)), options };
  }

  /** What the helper reports for one catalog item: found or not, the price, and whether its option still exists. */
  function priceFor(page, option) {
    if (!page) return { found: false, priceOre: null, optionFound: null };
    if (!option) return { found: true, priceOre: page.priceOre, optionFound: null };
    const match = page.options.find((o) => o.label === option);
    return { found: true, priceOre: match ? match.priceOre : null, optionFound: Boolean(match) };
  }

  const api = { parseProductPage, priceFor, jsonObjectAt };
  root.BagscenenShop = api;
})(globalThis);
