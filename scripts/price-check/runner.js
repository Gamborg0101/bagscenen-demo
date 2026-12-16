// Runs in a webshop tab where the admin is logged in, after shop-page.js. Reads each catalog product's page
// with the tab's own session and returns a compact report. Never posts anything to the shop.
await (async (items) => {
  const shop = globalThis.BagscenenShop;
  const pages = new Map();
  const out = [];
  for (const item of items) {
    if (!pages.has(item.webshopPath)) {
      let page = null;
      try {
        const res = await fetch(item.webshopPath, { credentials: "same-origin" });
        if (res.url.includes("/customer/account/login")) return "error:login";
        if (res.ok) page = shop.parseProductPage(await res.text());
      } catch {
        page = null;
      }
      pages.set(item.webshopPath, page);
    }
    out.push({ code: item.code, ...shop.priceFor(pages.get(item.webshopPath), item.option) });
  }
  // Most pages missing means a login or shop problem, not a changed catalog.
  if (out.filter((i) => !i.found).length > out.length / 2) return "error:notfound";
  // Compact ("CODE:price", or CODE:nopage / noopt / noprice), so the tool's output isn't cut off;
  // price-check.sh report turns it back into JSON. No "?", "=" or "&" in it.
  return out.map((i) => `${i.code}:${!i.found ? "nopage" : i.optionFound === false ? "noopt" : i.priceOre ?? "noprice"}`).join(",");
})(__ITEMS__);
