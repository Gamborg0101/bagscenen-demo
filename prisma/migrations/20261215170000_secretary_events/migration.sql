-- CreateEnum
CREATE TYPE "SecretaryEventKind" AS ENUM ('PHD_FORSVAR', 'RECEPTION', 'FORELAESNING', 'KONFERENCE', 'SEMINAR', 'FEST', 'ANDET');

-- CreateEnum
CREATE TYPE "SecretaryEventFunding" AS ENUM ('INSTITUT', 'AFDELING', 'FORSKNINGSPROGRAM', 'EKSTERN', 'ANDET');

-- CreateEnum
CREATE TYPE "SecretaryDrinksBy" AS ENUM ('ARRANGOER', 'SEKRETARIAT');

-- CreateEnum
CREATE TYPE "SecretaryEventAudience" AS ENUM ('ALLE', 'INVITEREDE');

-- CreateTable
CREATE TABLE "SecretaryEvent" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "kind" "SecretaryEventKind" NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3),
    "location" TEXT,
    "organiserName" TEXT,
    "organiserEmail" TEXT,
    "organiserPhone" TEXT,
    "guests" INTEGER,
    "coffee" BOOLEAN NOT NULL DEFAULT false,
    "coffeeAt" TEXT,
    "funding" "SecretaryEventFunding",
    "fundingNote" TEXT,
    "approved" BOOLEAN NOT NULL DEFAULT false,
    "helperSetupAt" TEXT,
    "helperCleanup" BOOLEAN NOT NULL DEFAULT false,
    "food" TEXT[],
    "drinks" TEXT[],
    "drinksBy" "SecretaryDrinksBy",
    "budgetKr" INTEGER,
    "signs" TEXT,
    "posters" INTEGER,
    "doorsOpenUntil" TEXT,
    "audience" "SecretaryEventAudience",
    "comment" TEXT,
    "anonymizedAt" TIMESTAMP(3),
    "eventId" TEXT,
    "createdById" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SecretaryEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SecretaryEvent_eventId_key" ON "SecretaryEvent"("eventId");

-- CreateIndex
CREATE INDEX "SecretaryEvent_startsAt_idx" ON "SecretaryEvent"("startsAt");

-- AddForeignKey
ALTER TABLE "SecretaryEvent" ADD CONSTRAINT "SecretaryEvent_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SecretaryEvent" ADD CONSTRAINT "SecretaryEvent_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SecretaryEvent" ADD CONSTRAINT "SecretaryEvent_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE SET NULL ON UPDATE CASCADE;
