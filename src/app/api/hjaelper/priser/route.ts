import { NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { DEMO_DISABLED_MESSAGE, isDemo } from "@/lib/demo";
import { requireHelperUser } from "@/lib/shop/helper-auth";
import { applyReport, reportSchema } from "@/lib/shop/report";

export const dynamic = "force-dynamic";

/**
 * A report from the price check (scripts/price-check.sh, run in a logged-in shop tab). Small price changes are applied (saved orders keep their prices);
 * a missing product or option, an unreadable price or a big change is flagged for ADMIN on Katalog.
 */
export async function POST(request: Request) {
  const user = await requireHelperUser(request);
  if (user instanceof NextResponse) return user;
  // Demo visitors share the admin account and the catalog isn't reloaded at night.
  if (isDemo()) return NextResponse.json({ error: DEMO_DISABLED_MESSAGE }, { status: 403 });
  const parsed = reportSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Ugyldig rapport." }, { status: 400 });

  const items = await db.catalogItem.findMany({
    where: { active: true, code: { in: parsed.data.items.map((i) => i.code) } },
    select: { id: true, code: true, option: true, unitPriceOre: true, helperFlag: true },
  });
  const { updates, changed, flagged } = applyReport(items, parsed.data);
  const now = new Date();
  await db.$transaction(
    updates.map((u) =>
      db.catalogItem.update({
        where: { id: u.id },
        data: { helperFlag: u.helperFlag, ...(u.unitPriceOre !== undefined && { unitPriceOre: u.unitPriceOre }), ...(u.priceChecked && { priceCheckedAt: now }) },
      }),
    ),
  );
  await audit(user.id, "catalog.helper.prices", "CatalogItem");
  return NextResponse.json({ checked: updates.length, changed, flagged });
}
