// Pure: what of a server error may be kept for ADMIN to read. Tested in error-scrub.test.ts.

/** The first line of the message, without anything that could be personal data or an id, and short. */
export function scrubMessage(message: string): string {
  const firstLine = message.split("\n").find((l) => l.trim()) ?? "";
  return firstLine
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[e-mail]")
    .replace(/\bc[a-z0-9]{20,}\b/g, "[id]")
    .replace(/"[^"]*"|'[^']*'|`[^`]*`/g, "[…]")
    .replace(/\d{4,}/g, "[tal]")
    .trim()
    .slice(0, 300);
}

/** Next.js route types we expect; anything else is stored as "other". */
export function errorKind(routeType: unknown): string {
  return routeType === "render" || routeType === "route" || routeType === "action" || routeType === "middleware" ? routeType : "other";
}
