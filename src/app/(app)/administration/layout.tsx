import { requireAdministration } from "@/lib/session";

// A second lock on the administration area. Layouts don't run for Server Actions, so every page and action guards itself too.
export default async function AdministrationLayout({ children }: { children: React.ReactNode }) {
  await requireAdministration();
  return children;
}
