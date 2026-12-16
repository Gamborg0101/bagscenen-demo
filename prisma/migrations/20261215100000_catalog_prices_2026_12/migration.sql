-- Catalog checked by hand against the IT webshop on 2026-12-15.
-- Saved orders keep their snapshot lines; only new shopping lists use these.

-- Standard 14": the EliteBook 6 G1a is no longer sold; the shop's standard 14" is now the EliteBook 8 G1i 14" (charger included).
UPDATE "CatalogItem" SET "webshopName" = 'HP Elitebook 8 G1i - 14" - Performance', "unitPriceOre" = 535900 WHERE "code" = 'PC_STD14';
-- Standard 16" with numeric keypad: the EliteBook 8 G1i 16" is gone; the ThinkPad T16 Gen 4 Performance has the keypad and a charger.
UPDATE "CatalogItem" SET "webshopName" = 'Lenovo Thinkpad T16 Gen 4 - Performance', "unitPriceOre" = 695700 WHERE "code" = 'PC_STD16';
-- MacBook Pro 14": the M5 model is replaced by the M6 (still without a power adapter).
UPDATE "CatalogItem" SET "webshopName" = 'Apple MacBook Pro 14,2" - M6 Space Black', "unitPriceOre" = 1525200 WHERE "code" = 'MAC_PRO14';
UPDATE "CatalogItem" SET "unitPriceOre" = 137900 WHERE "code" = 'MON_27';

-- Everything else matched the shop. The 70W Apple adapter is no longer offered, so it stays unchecked.
UPDATE "CatalogItem" SET "priceCheckedAt" = CURRENT_TIMESTAMP WHERE "code" <> 'MAC_CHARGER_70W';
