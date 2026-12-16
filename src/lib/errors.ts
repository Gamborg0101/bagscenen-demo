import "server-only";
import { db } from "@/lib/db";
import { errorKind, scrubMessage } from "@/lib/error-scrub";

const FLOOD_LIMIT_PER_HOUR = 200;

/**
 * Saves a server error for ADMIN (the log page), without personal data. Never throws: reporting an error
 * must not cause another one. A burst of errors is capped so a loop can't fill the table.
 */
export async function recordError(error: unknown, where: { routeType: unknown; routePath: string }) {
  const err = error instanceof Error ? error : new Error(String(error));
  const rawDigest = (err as Error & { digest?: unknown }).digest;
  const digest = typeof rawDigest === "string" ? rawDigest.slice(0, 100) : null;
  const kind = errorKind(where.routeType);
  console.error(`[bagscenen:error] ${kind} ${where.routePath} ${err.name}${digest ? ` digest=${digest}` : ""}`);
  try {
    const hourAgo = new Date(Date.now() - 3_600_000);
    if ((await db.errorEvent.count({ where: { createdAt: { gt: hourAgo } } })) >= FLOOD_LIMIT_PER_HOUR) return;
    if (digest && (await db.errorEvent.count({ where: { digest } })) > 0) return;
    await db.errorEvent.create({
      data: { digest, kind, path: where.routePath.slice(0, 200), name: err.name.slice(0, 100), message: scrubMessage(err.message) },
    });
  } catch (e) {
    console.error("[bagscenen:error] could not record the error", e instanceof Error ? e.name : e);
  }
}
