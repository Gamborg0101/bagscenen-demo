import { requireTeknik } from "@/lib/session";

// A second lock on the teknik area. Layouts don't run for Server Actions, so every page and action guards itself too.
export default async function TeknikLayout({ children }: { children: React.ReactNode }) {
  await requireTeknik();
  return children;
}
