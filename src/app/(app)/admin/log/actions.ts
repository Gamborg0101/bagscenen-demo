"use server";

import { revalidatePath } from "next/cache";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { DEMO_DISABLED_MESSAGE, isDemo } from "@/lib/demo";
import { runRetention } from "@/lib/retention";
import { requireAdmin } from "@/lib/session";

export async function markErrorsSeen() {
  const actor = await requireAdmin();
  await db.errorEvent.updateMany({ where: { seenAt: null }, data: { seenAt: new Date() } });
  await audit(actor.id, "errors.seen", "System");
  revalidatePath("/admin/log");
  revalidatePath("/", "layout");
}

export type RetentionState = { summary?: string; error?: string };

export async function runRetentionNow(): Promise<RetentionState> {
  const actor = await requireAdmin();
  // The demo reloads its data at night instead; retention here could empty the shared accounts' data.
  if (isDemo()) return { error: DEMO_DISABLED_MESSAGE };
  const r = await runRetention();
  await audit(actor.id, "retention.run", "System");
  revalidatePath("/admin/log");
  const total = Object.values(r).reduce((a, b) => a + b, 0);
  return { summary: total === 0 ? "Intet at rydde op." : `Ryddet op: ${total} poster.` };
}
