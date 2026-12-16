import { requireTeknik } from "@/lib/session";

// A second lock on the teknik admin pages. Layouts don't run for Server Actions, so every page and action guards itself too.
export default async function TeknikAdminLayout({ children }: { children: React.ReactNode }) {
  await requireTeknik("LEAD");
  return children;
}
