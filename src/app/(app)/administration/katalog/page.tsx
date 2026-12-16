import { formatShortDay } from "@/lib/datetime";
import { db } from "@/lib/db";
import { ORG } from "@/lib/org";
import { PRICE_CHECK_DAYS, priceCheckDue } from "@/lib/orders/catalog";
import { requireAdmin } from "@/lib/session";
import { CatalogRow } from "./catalog-row";

export const metadata = { title: "Katalog · Bagscenen" };

/** Prices: the shop helper keeps them up to date (small changes); ADMIN settles what it flags, or edits by hand. */
export default async function CatalogPage() {
  await requireAdmin();
  const items = await db.catalogItem.findMany({ orderBy: [{ category: "asc" }, { code: "asc" }] });
  const due = items.filter((i) => i.active && priceCheckDue(i.priceCheckedAt)).length;

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight">Katalog</h1>
        <p className="text-sm text-muted">
          Priserne i computerbestillingerne, i kr. ekskl. moms. Pristjekket (med en nøgle fra Profil) læser dem i
          {ORG.itShop}; små ændringer gemmes af sig selv, resten står her. Du kan også rette
          en pris i hånden: åbn produktet, ret prisen, og tryk “Gem”. Sæt flueben i “Ingen leveringsdato”, når webshoppen ikke kan
          levere: så står det på bestillingerne, og formularen anbefaler et andet produkt. Gemte bestillinger beholder deres
          priser.
        </p>
        {due > 0 && (
          <p role="status" className="border-l-2 border-warn pl-2 text-sm">
            {due} {due === 1 ? "pris er" : "priser er"} ikke tjekket i {PRICE_CHECK_DAYS} dage.
          </p>
        )}
      </div>

      <ul className="divide-y divide-line border-y border-line">
        {items.map((i) => (
          <li key={i.id} className={`space-y-1.5 py-3 ${i.active ? "" : "text-muted"}`}>
            <div className="flex flex-wrap items-baseline gap-x-3">
              <span className="font-medium">{i.webshopName}</span>
              {i.option && <span className="text-xs text-muted">Vælg: {i.option}</span>}
              {i.included && <span className="text-xs text-muted">Følger med: {i.included}</span>}
              <span className="font-mono text-xs text-muted">{i.code}</span>
              {i.webshopPath && (
                <a href={`${ORG.itShopUrl}${i.webshopPath}`} target="_blank" rel="noopener noreferrer" className="text-xs underline underline-offset-2">
                  Åbn i webshoppen
                </a>
              )}
            </div>
            {i.helperFlag && (
              <p role="status" className="border-l-2 border-warn pl-2 text-sm">
                {i.helperFlag}
              </p>
            )}
            <CatalogRow id={i.id} code={i.code} price={(i.unitPriceOre / 100).toLocaleString("da-DK")} active={i.active} noDeliveryDate={i.noDeliveryDate} />
            <p className={`text-xs ${i.active && priceCheckDue(i.priceCheckedAt) ? "text-danger" : "text-muted"}`}>
              {i.priceCheckedAt ? `Pris tjekket ${formatShortDay(i.priceCheckedAt)}` : "Prisen er ikke tjekket endnu"}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
