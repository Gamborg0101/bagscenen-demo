-- The shop's option is '13" & 14"' (it was misread as '13"/14"'; the price check found it). Open orders get the shop's text too.
UPDATE "CatalogItem" SET "option" = 'Effekt: 70W MacBook Pro 13" & 14"' WHERE "code" = 'MAC_CHARGER_70W';
UPDATE "ComputerOrderLine" SET "option" = 'Effekt: 70W MacBook Pro 13" & 14"'
  WHERE "code" = 'MAC_CHARGER_70W' AND "orderId" IN (SELECT "id" FROM "ComputerOrder" WHERE "status" IN ('DRAFT', 'SUBMITTED'));
