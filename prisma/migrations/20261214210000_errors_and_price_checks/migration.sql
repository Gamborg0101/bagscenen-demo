-- Server errors shown to ADMIN, and when a catalog price was last checked.
ALTER TABLE "CatalogItem" ADD COLUMN "priceCheckedAt" TIMESTAMP(3);

CREATE TABLE "ErrorEvent" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "digest" TEXT,
    "kind" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "seenAt" TIMESTAMP(3),
    CONSTRAINT "ErrorEvent_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ErrorEvent_createdAt_idx" ON "ErrorEvent"("createdAt");
