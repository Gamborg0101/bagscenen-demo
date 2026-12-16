"use client";

import { useEffect } from "react";

/**
 * Re-applies the saved theme once React has rendered <html> on the client. The inline script in the root
 * layout sets it before first paint, but when a page inside the app calls notFound() React renders the error
 * page on the client and replaces <html>, dropping that class (dark mode turned white on a 404).
 */
export function ThemeSync() {
  useEffect(() => {
    try {
      const saved = localStorage.getItem("theme");
      const dark = saved === "dark" || (!saved && matchMedia("(prefers-color-scheme: dark)").matches);
      document.documentElement.classList.toggle("dark", dark);
    } catch {
      // No storage (private mode): the system preference from the inline script stands.
    }
  }, []);
  return null;
}
