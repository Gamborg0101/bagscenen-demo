"use client";

import { useEffect } from "react";

/** Local dev auto-login (DEV_AUTO_LOGIN): submits the given form once, as if its button was clicked. */
export function AutoSubmit({ formId }: { formId: string }) {
  useEffect(() => {
    (document.getElementById(formId) as HTMLFormElement | null)?.requestSubmit();
  }, [formId]);
  return null;
}
