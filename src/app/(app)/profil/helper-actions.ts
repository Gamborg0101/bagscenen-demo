"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { DEMO_DISABLED_MESSAGE, isDemo } from "@/lib/demo";
import { requireAdmin } from "@/lib/session";
import { generateToken, hashToken } from "@/lib/tokens";

export type HelperKeyState = { key?: string; error?: string };

/** ADMIN's key for the price check. Shown once; only its hash is stored. */
export async function createHelperKey(_prev: HelperKeyState, _formData: FormData): Promise<HelperKeyState> {
  void _formData;
  const user = await requireAdmin();
  // The demo accounts are shared: a key would outlive the visitor.
  if (isDemo()) return { error: DEMO_DISABLED_MESSAGE };
  const active = await db.shopHelperToken.count({ where: { userId: user.id, revokedAt: null } });
  if (active >= 5) return { error: "Du har allerede 5 nøgler. Tilbagekald en, du ikke bruger." };
  const key = generateToken();
  const row = await db.shopHelperToken.create({ data: { userId: user.id, tokenHash: hashToken(key) } });
  await audit(user.id, "shopHelper.token.create", "ShopHelperToken", row.id);
  revalidatePath("/profil");
  return { key };
}

export async function revokeHelperKey(formData: FormData) {
  const user = await requireAdmin();
  const id = z.cuid().parse(formData.get("id"));
  const { count } = await db.shopHelperToken.updateMany({ where: { id, userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } });
  if (count === 0) return;
  await audit(user.id, "shopHelper.token.revoke", "ShopHelperToken", id);
  revalidatePath("/profil");
}
