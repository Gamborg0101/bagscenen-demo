"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { DEMO_DISABLED_MESSAGE, isDemo } from "@/lib/demo";
import { parseKr } from "@/lib/orders/catalog";
import { requireAdmin } from "@/lib/session";

export type CatalogState = {
  error?: string;
  saved?: number;
  /** What was submitted, so the row keeps it after an error (React resets the form after every action). */
  values?: { price: string; active: boolean; noDeliveryDate: boolean };
};

const schema = z.object({ id: z.cuid(), price: z.string().max(40), active: z.enum(["on"]).optional(), noDeliveryDate: z.enum(["on"]).optional() });

/** ADMIN updates a price after checking the webshop; that also counts as "checked today". Saved orders keep their prices. */
export async function updateCatalogItem(_prev: CatalogState, formData: FormData): Promise<CatalogState> {
  const actor = await requireAdmin();
  const values = {
    price: String(formData.get("price") ?? ""),
    active: formData.get("active") === "on",
    noDeliveryDate: formData.get("noDeliveryDate") === "on",
  };
  // Demo visitors share the admin account and the catalog isn't reloaded at night.
  if (isDemo()) return { error: DEMO_DISABLED_MESSAGE, values };
  const parsed = schema.safeParse({
    id: formData.get("id"),
    price: formData.get("price"),
    active: formData.get("active") ?? undefined,
    noDeliveryDate: formData.get("noDeliveryDate") ?? undefined,
  });
  if (!parsed.success) return { error: "Ugyldigt input.", values };
  const ore = parseKr(parsed.data.price);
  if (ore === null) return { error: "Skriv prisen i kroner ekskl. moms, fx 1.035 eller 1035,50.", values };

  const { count } = await db.catalogItem.updateMany({
    where: { id: parsed.data.id },
    data: { unitPriceOre: ore, active: parsed.data.active === "on", noDeliveryDate: parsed.data.noDeliveryDate === "on", priceCheckedAt: new Date(), helperFlag: null },
  });
  if (count === 0) return { error: "Produktet findes ikke længere." };
  await audit(actor.id, "catalog.update", "CatalogItem", parsed.data.id);
  revalidatePath("/administration/katalog");
  return { saved: Date.now() };
}
