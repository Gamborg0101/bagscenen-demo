-- CreateEnum
CREATE TYPE "Platform" AS ENUM ('PC', 'MAC', 'ANY');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'ORDERED', 'DELIVERED', 'CANCELLED');

-- CreateTable
CREATE TABLE "CatalogItem" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "platform" "Platform" NOT NULL,
    "webshopName" TEXT NOT NULL,
    "webshopUrl" TEXT,
    "option" TEXT,
    "unitPriceOre" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CatalogItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ComputerOrder" (
    "id" TEXT NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'DRAFT',
    "createdById" TEXT,
    "employeeName" TEXT,
    "employeeId" TEXT,
    "employeeEmail" TEXT,
    "department" TEXT,
    "startDate" DATE,
    "comments" TEXT,
    "answers" JSONB NOT NULL,
    "derived" JSONB NOT NULL,
    "approvals" TEXT[],
    "totalOre" INTEGER NOT NULL,
    "closedAt" TIMESTAMP(3),
    "anonymizedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ComputerOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ComputerOrderLine" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "sortKey" INTEGER NOT NULL,
    "code" TEXT NOT NULL,
    "webshopName" TEXT NOT NULL,
    "option" TEXT,
    "quantity" INTEGER NOT NULL,
    "unitPriceOre" INTEGER NOT NULL,
    "lineTotalOre" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,

    CONSTRAINT "ComputerOrderLine_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CatalogItem_code_key" ON "CatalogItem"("code");

-- CreateIndex
CREATE INDEX "ComputerOrder_createdById_createdAt_idx" ON "ComputerOrder"("createdById", "createdAt");

-- CreateIndex
CREATE INDEX "ComputerOrder_status_closedAt_idx" ON "ComputerOrder"("status", "closedAt");

-- CreateIndex
CREATE INDEX "ComputerOrderLine_orderId_idx" ON "ComputerOrderLine"("orderId");

-- AddForeignKey
ALTER TABLE "ComputerOrder" ADD CONSTRAINT "ComputerOrder_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComputerOrderLine" ADD CONSTRAINT "ComputerOrderLine_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "ComputerOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Catalog seed (prices in øre, excl. VAT). Webshop URLs are not known yet.
INSERT INTO "CatalogItem" ("id", "code", "category", "platform", "webshopName", "option", "unitPriceOre", "updatedAt") VALUES
  ('catalog0001seed000000000', 'PC_STD14', 'Computer', 'PC', 'HP EliteBook 6 G1a 14" AI - Performance', 'Charger included', 402800, CURRENT_TIMESTAMP),
  ('catalog0002seed000000000', 'PC_STD16', 'Computer', 'PC', 'HP Elitebook 8 G1i - 16" - Performance', 'Charger included', 559000, CURRENT_TIMESTAMP),
  ('catalog0003seed000000000', 'PC_PERF14', 'Computer', 'PC', 'Lenovo ThinkPad T14 Gen 6 - High Performance', 'Charger included', 921100, CURRENT_TIMESTAMP),
  ('catalog0004seed000000000', 'PC_PERF16', 'Computer', 'PC', 'Lenovo ThinkPad T16 Gen 4 - High Performance', 'Charger included', 1001700, CURRENT_TIMESTAMP),
  ('catalog0005seed000000000', 'PC_DESKTOP', 'Computer', 'PC', 'HP Prodesk 4 G1i Mini', 'Needs monitor, keyboard and mouse', 742100, CURRENT_TIMESTAMP),
  ('catalog0006seed000000000', 'MAC_AIR13', 'Computer', 'MAC', 'Apple MacBook Air - 13.6" M5 Midnight', NULL, 1020000, CURRENT_TIMESTAMP),
  ('catalog0007seed000000000', 'MAC_PRO14', 'Computer', 'MAC', 'Apple MacBook Pro 14,2" - M5 Space Black', NULL, 1531500, CURRENT_TIMESTAMP),
  ('catalog0008seed000000000', 'MAC_PRO14_PRO', 'Computer', 'MAC', 'Apple MacBook Pro - 14.2 - Apple M5 Pro - Space Black', NULL, 1950400, CURRENT_TIMESTAMP),
  ('catalog0009seed000000000', 'MAC_CHARGER_30W', 'Charger', 'MAC', 'Apple USB-C Power Adapter', 'Choose option: 30W MacBook Air', 30000, CURRENT_TIMESTAMP),
  ('catalog0010seed000000000', 'MAC_CHARGER_70W', 'Charger', 'MAC', 'Apple USB-C Power Adapter', 'Choose option: 70W MacBook Pro 13"/14"', 46000, CURRENT_TIMESTAMP),
  ('catalog0011seed000000000', 'MAC_MAGSAFE', 'Charger', 'MAC', 'Apple Strømkabel USB-C til MagSafe 3', NULL, 34300, CURRENT_TIMESTAMP),
  ('catalog0012seed000000000', 'MON_24', 'Monitor', 'ANY', 'Lenovo ThinkVision T24d-40 24" w/ built-in docking station', 'USB-C and DisplayPort cable included', 103500, CURRENT_TIMESTAMP),
  ('catalog0013seed000000000', 'MON_27', 'Monitor', 'ANY', 'Lenovo ThinkVision T27qd-4v QHD w/ built-in docking station and webcam', 'USB-C and DisplayPort cable included', 136600, CURRENT_TIMESTAMP),
  ('catalog0014seed000000000', 'MON_34', 'Monitor', 'ANY', 'Lenovo ThinkVision T34WD-40 34" curved w/ built-in docking station', 'USB-C cable included', 196700, CURRENT_TIMESTAMP),
  ('catalog0015seed000000000', 'DOCK', 'Dock', 'ANY', 'HP USB-C Dock G6', NULL, 70500, CURRENT_TIMESTAMP),
  ('catalog0016seed000000000', 'DP_CABLE', 'Cable', 'PC', 'DisplayPort Cables', 'Choose length: 2M', 2000, CURRENT_TIMESTAMP),
  ('catalog0017seed000000000', 'DP_CABLE_1', 'Cable', 'ANY', 'DisplayPort Cables', 'Choose length: 2M', 2000, CURRENT_TIMESTAMP),
  ('catalog0018seed000000000', 'DP_CABLE_MAC2', 'Cable', 'MAC', 'DisplayPort Cables', 'Choose length: 2M', 2000, CURRENT_TIMESTAMP),
  ('catalog0019seed000000000', 'MAC_HDMI_ADAPTER', 'Cable', 'MAC', 'Mercodan PRO USB-C to HDMI adapter', NULL, 23000, CURRENT_TIMESTAMP),
  ('catalog0020seed000000000', 'MAC_HDMI_CABLE', 'Cable', 'MAC', 'HDMI Cables', 'Choose length: 2M', 4500, CURRENT_TIMESTAMP),
  ('catalog0021seed000000000', 'HDMI_CABLE_LAPTOP34', 'Cable', 'PC', 'HDMI Cables', 'Choose length: 2M', 4500, CURRENT_TIMESTAMP),
  ('catalog0022seed000000000', 'DP_CABLE_DESKTOP34', 'Cable', 'PC', 'DisplayPort Cables', 'Choose length: 2M', 2000, CURRENT_TIMESTAMP),
  ('catalog0023seed000000000', 'HDMI_CABLE_DESKTOP34', 'Cable', 'PC', 'HDMI Cables', 'Choose length: 2M', 4500, CURRENT_TIMESTAMP),
  ('catalog0024seed000000000', 'KBM_STD_PC', 'Keyboard and mouse', 'PC', 'Logitech MK540 Wireless', 'Choose language: Dansk', 32400, CURRENT_TIMESTAMP),
  ('catalog0025seed000000000', 'KBM_STD_PC_EN', 'Keyboard and mouse', 'PC', 'Logitech MK540 Wireless', 'Choose language: Engelsk', 38500, CURRENT_TIMESTAMP),
  ('catalog0026seed000000000', 'MOUSE_PC', 'Keyboard and mouse', 'PC', 'Logitech M240 for Business', NULL, 16900, CURRENT_TIMESTAMP),
  ('catalog0027seed000000000', 'KB_STD_MAC', 'Keyboard and mouse', 'MAC', 'Apple Magic Keyboard USB-C', 'Choose variant: Danish', 64300, CURRENT_TIMESTAMP),
  ('catalog0028seed000000000', 'KB_STD_MAC_EN', 'Keyboard and mouse', 'MAC', 'Apple Magic Keyboard USB-C', 'Choose variant: English', 64300, CURRENT_TIMESTAMP),
  ('catalog0029seed000000000', 'MOUSE_MAC', 'Keyboard and mouse', 'MAC', 'Apple Magic Mouse 2', NULL, 53700, CURRENT_TIMESTAMP),
  ('catalog0030seed000000000', 'MOUSE_MAC_ONLY', 'Keyboard and mouse', 'MAC', 'Apple Magic Mouse 2', NULL, 53700, CURRENT_TIMESTAMP);
