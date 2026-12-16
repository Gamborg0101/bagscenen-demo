-- Rechecked against the webshop's product pages on 2026-12-15 (every option read from the page itself).
-- The 70W adapter is still sold (460 kr., one of four "Effekt" options), so its price is checked too.
UPDATE "CatalogItem" SET "priceCheckedAt" = CURRENT_TIMESTAMP WHERE "code" = 'MAC_CHARGER_70W';

-- Option text as the shop names the choice, so the secretary picks the same words on the product page.
UPDATE "CatalogItem" SET "option" = 'Effekt: 30W MacBook Air' WHERE "code" = 'MAC_CHARGER_30W';
UPDATE "CatalogItem" SET "option" = 'Effekt: 70W MacBook Pro 13"/14"' WHERE "code" = 'MAC_CHARGER_70W';
UPDATE "CatalogItem" SET "option" = 'Length: 2M' WHERE "code" IN ('DP_CABLE_2M', 'HDMI_CABLE_2M');
UPDATE "CatalogItem" SET "option" = 'Sprog: Dansk' WHERE "code" = 'KBM_STD_PC';
UPDATE "CatalogItem" SET "option" = 'Sprog: Engelsk' WHERE "code" = 'KBM_STD_PC_EN';
UPDATE "CatalogItem" SET "option" = 'Variant: Danish' WHERE "code" = 'KB_STD_MAC';
UPDATE "CatalogItem" SET "option" = 'Variant: English' WHERE "code" = 'KB_STD_MAC_EN';
