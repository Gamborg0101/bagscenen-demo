-- Half-answered drafts (no derived values or lines yet) and orders closed by retention.
ALTER TYPE "OrderStatus" ADD VALUE 'CLOSED';
ALTER TABLE "ComputerOrder" ALTER COLUMN "derived" DROP NOT NULL;
