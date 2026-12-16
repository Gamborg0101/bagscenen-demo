-- Feedback round: what comes in the box apart from shop choices, delivery dates, a power strip,
-- department heads for MacBook approval, and notes on orders.

ALTER TABLE "CatalogItem" ADD COLUMN "included" TEXT, ADD COLUMN "noDeliveryDate" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "ComputerOrderLine" ADD COLUMN "included" TEXT;
ALTER TABLE "ComputerOrder" ADD COLUMN "macApprovedBy" TEXT;

-- "Charger included" and the monitors' cables are not something to pick in the shop: they come in the box.
UPDATE "CatalogItem" SET "included" = "option", "option" = NULL
  WHERE "option" IN ('Charger included', 'USB-C and DisplayPort cable included', 'USB-C cable included');
UPDATE "ComputerOrderLine" SET "included" = "option", "option" = NULL
  WHERE "option" IN ('Charger included', 'USB-C and DisplayPort cable included', 'USB-C cable included');
-- The desktop's "needs monitor, keyboard and mouse" is already said by the shopping list's notes.
UPDATE "CatalogItem" SET "option" = NULL WHERE "code" = 'PC_DESKTOP';
UPDATE "ComputerOrderLine" SET "option" = NULL WHERE "code" = 'PC_DESKTOP';

-- The shop says it has no confirmed delivery date for the MacBook Air M5 (checked 2026-12-15).
UPDATE "CatalogItem" SET "noDeliveryDate" = true WHERE "code" = 'MAC_AIR13';

INSERT INTO "CatalogItem" ("id", "code", "category", "platform", "webshopName", "option", "unitPriceOre", "priceCheckedAt", "updatedAt") VALUES
  ('catalog0031seed000000000', 'POWER_STRIP', 'Power', 'ANY', 'Power Strip - 3 m', NULL, 7500, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

CREATE TABLE "ComputerOrderNote" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "authorId" TEXT,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ComputerOrderNote_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ComputerOrderNote_orderId_createdAt_idx" ON "ComputerOrderNote"("orderId", "createdAt");
ALTER TABLE "ComputerOrderNote" ADD CONSTRAINT "ComputerOrderNote_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "ComputerOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ComputerOrderNote" ADD CONSTRAINT "ComputerOrderNote_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "DepartmentHead" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "department" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "DepartmentHead_pkey" PRIMARY KEY ("id")
);
