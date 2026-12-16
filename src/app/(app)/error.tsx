"use client";

import { ErrorView } from "@/components/error-view";

// The error is already saved for ADMIN on the server (src/instrumentation.ts); here the user gets the code.
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorView digest={error.digest} reset={reset} />;
}
