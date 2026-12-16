-- The catalog had one row per shopping-list rule, so the same webshop product (same name and option)
-- appeared several times and a price had to be updated in several places. Now one row per product.
-- Order lines are snapshots (no foreign key), so saved orders are untouched.

UPDATE "CatalogItem" SET "code" = 'DP_CABLE_2M', "platform" = 'ANY' WHERE "code" = 'DP_CABLE_1';
DELETE FROM "CatalogItem" WHERE "code" IN ('DP_CABLE', 'DP_CABLE_MAC2', 'DP_CABLE_DESKTOP34');

UPDATE "CatalogItem" SET "code" = 'HDMI_CABLE_2M', "platform" = 'ANY' WHERE "code" = 'HDMI_CABLE_LAPTOP34';
DELETE FROM "CatalogItem" WHERE "code" IN ('MAC_HDMI_CABLE', 'HDMI_CABLE_DESKTOP34');

DELETE FROM "CatalogItem" WHERE "code" = 'MOUSE_MAC_ONLY';
