-- "Lagt i kurv": which lines of an ORDERED order are in the webshop basket, shared by every secretary.
ALTER TABLE "ComputerOrderLine" ADD COLUMN "shopCheckedAt" TIMESTAMP(3);
