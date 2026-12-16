import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireHelperUser } from "@/lib/shop/helper-auth";

export const dynamic = "force-dynamic";

/** The products the price check reads: where each is in the webshop, and which option the orders use. */
export async function GET(request: Request) {
  const user = await requireHelperUser(request);
  if (user instanceof NextResponse) return user;
  const items = await db.catalogItem.findMany({
    where: { active: true, webshopPath: { not: null } },
    select: { code: true, webshopName: true, webshopPath: true, option: true, unitPriceOre: true },
    orderBy: { code: "asc" },
  });
  return NextResponse.json({ user: user.firstName, items });
}
