-- The shop helper (browser extension): product pages in the webshop, what it couldn't settle, and its keys.
ALTER TABLE "CatalogItem" RENAME COLUMN "webshopUrl" TO "webshopPath";
ALTER TABLE "CatalogItem" ADD COLUMN "helperFlag" TEXT;

-- Paths as the webshop lists them (checked 2026-12-15); the base URL lives in ORG.itShopUrl.
UPDATE "CatalogItem" SET "webshopPath" = '/hp-usb-c-dock-g6' WHERE "code" = 'DOCK';
UPDATE "CatalogItem" SET "webshopPath" = '/displayport-cables' WHERE "code" = 'DP_CABLE_2M';
UPDATE "CatalogItem" SET "webshopPath" = '/hdmi-cable' WHERE "code" = 'HDMI_CABLE_2M';
UPDATE "CatalogItem" SET "webshopPath" = '/logitech-mk540' WHERE "code" IN ('KBM_STD_PC', 'KBM_STD_PC_EN');
UPDATE "CatalogItem" SET "webshopPath" = '/apple-magic-keyboard-usb-c-bluetooth' WHERE "code" IN ('KB_STD_MAC', 'KB_STD_MAC_EN');
UPDATE "CatalogItem" SET "webshopPath" = '/apple-macbook-air-13-6-m5-midnight' WHERE "code" = 'MAC_AIR13';
UPDATE "CatalogItem" SET "webshopPath" = '/apple-usb-c-power-adapter' WHERE "code" IN ('MAC_CHARGER_30W', 'MAC_CHARGER_70W');
UPDATE "CatalogItem" SET "webshopPath" = '/mercodan-pro-usb-c-adapter-usb-c-han-hdmi-hun' WHERE "code" = 'MAC_HDMI_ADAPTER';
UPDATE "CatalogItem" SET "webshopPath" = '/apple-stromkabel-usb-c-han-til-magsafe-3-han' WHERE "code" = 'MAC_MAGSAFE';
UPDATE "CatalogItem" SET "webshopPath" = '/apple-macbook-neo-13-silver' WHERE "code" = 'MAC_NEO13';
UPDATE "CatalogItem" SET "webshopPath" = '/apple-macbook-pro-14-2-m6-space-black' WHERE "code" = 'MAC_PRO14';
UPDATE "CatalogItem" SET "webshopPath" = '/apple-macbook-pro-14-2-apple-m5-pro' WHERE "code" = 'MAC_PRO14_PRO';
UPDATE "CatalogItem" SET "webshopPath" = '/lenovo-thinkvision-t24d-40-24-w-built-in-docking-station' WHERE "code" = 'MON_24';
UPDATE "CatalogItem" SET "webshopPath" = '/lenovo-thinkvision-t27qd-4v-led-skaerm-qhd-w-built-in-docking-station' WHERE "code" = 'MON_27';
UPDATE "CatalogItem" SET "webshopPath" = '/lenovo-thinkvision-t34wd-40-led-skaerm-kurvet-34-hdr' WHERE "code" = 'MON_34';
UPDATE "CatalogItem" SET "webshopPath" = '/apple-magic-mouse-2' WHERE "code" = 'MOUSE_MAC';
UPDATE "CatalogItem" SET "webshopPath" = '/logitech-m240-for-business-mus-hojre-og-venstrehandet-optisk-3-knapper-tradlos-bluetooth-logitech-logi-bolt-usb-modtager-grafit' WHERE "code" = 'MOUSE_PC';
UPDATE "CatalogItem" SET "webshopPath" = '/hp-prodesk-4-g1i-mini' WHERE "code" = 'PC_DESKTOP';
UPDATE "CatalogItem" SET "webshopPath" = '/lenovo-thinkpad-t14-gen-6-high-performance' WHERE "code" = 'PC_PERF14';
UPDATE "CatalogItem" SET "webshopPath" = '/lenovo-thinkpad-t16-gen-4-high-performance' WHERE "code" = 'PC_PERF16';
UPDATE "CatalogItem" SET "webshopPath" = '/hp-elitebook-8-g1i-14-ngai-performance' WHERE "code" = 'PC_STD14';
UPDATE "CatalogItem" SET "webshopPath" = '/lenovo-thinkpad-t16-performance-arrow-lake' WHERE "code" = 'PC_STD16';
UPDATE "CatalogItem" SET "webshopPath" = '/power-socket-3m' WHERE "code" = 'POWER_STRIP';

CREATE TABLE "ShopHelperToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "ShopHelperToken_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ShopHelperToken_tokenHash_key" ON "ShopHelperToken"("tokenHash");
CREATE INDEX "ShopHelperToken_userId_idx" ON "ShopHelperToken"("userId");
ALTER TABLE "ShopHelperToken" ADD CONSTRAINT "ShopHelperToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
