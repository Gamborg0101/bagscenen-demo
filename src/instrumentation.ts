import type { Instrumentation } from "next";

// Every server error (pages, route handlers, Server Actions) is saved for ADMIN; see src/lib/errors.ts.
export const onRequestError: Instrumentation.onRequestError = async (error, _request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { recordError } = await import("@/lib/errors");
  await recordError(error, { routeType: context.routeType, routePath: context.routePath });
};
