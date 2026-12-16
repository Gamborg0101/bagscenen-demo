"use client";

import "./globals.css";
import { ErrorView } from "@/components/error-view";

/** When even the root layout fails. It replaces the whole document, so it brings its own <html>. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="da">
      <body className="bg-bg px-4 text-fg antialiased">
        <ErrorView digest={error.digest} reset={reset} />
      </body>
    </html>
  );
}
