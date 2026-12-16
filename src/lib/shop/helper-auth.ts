import "server-only";
import { NextResponse } from "next/server";
import { gate } from "@/lib/areas";
import { db } from "@/lib/db";
import { hashToken } from "@/lib/tokens";

export type HelperUser = { id: string; firstName: string };

/**
 * The price check (scripts/price-check.sh) signs in with a key from ADMIN's profile page, sent as
 * "Authorization: Bearer <key>". The key's owner must still be ADMIN, as for requireAdmin(). Returns the
 * user, or the response to send: 401 for a missing, unknown or revoked key, 404 for anyone else (as a
 * wrong area is everywhere).
 */
export async function requireHelperUser(request: Request): Promise<HelperUser | NextResponse> {
  const header = request.headers.get("authorization") ?? "";
  const key = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(key)) return unauthorized();
  const token = await db.shopHelperToken.findUnique({
    where: { tokenHash: hashToken(key) },
    select: { id: true, revokedAt: true, user: { select: { id: true, firstName: true, role: true, status: true, anonymizedAt: true } } },
  });
  if (!token || token.revokedAt) return unauthorized();
  const verdict = gate(token.user, { area: "teknik", minRole: "ADMIN" });
  if (verdict === "login" || verdict === "pending") return unauthorized();
  if (verdict !== "ok") return NextResponse.json({ error: "Ikke fundet." }, { status: 404 });
  await db.shopHelperToken.update({ where: { id: token.id }, data: { lastUsedAt: new Date() } });
  return { id: token.user.id, firstName: token.user.firstName };
}

function unauthorized() {
  return NextResponse.json({ error: "Nøglen virker ikke. Lav en ny under Profil i Bagscenen." }, { status: 401 });
}
