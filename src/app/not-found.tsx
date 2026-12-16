import Link from "next/link";
import { buttonClass } from "@/components/styles";

export const metadata = { title: "Ikke fundet · Bagscenen" };

// Unknown and forbidden pages look the same on purpose (see CLAUDE.md).
export default function NotFound() {
  return (
    <div className="mx-auto max-w-md space-y-4 px-4 py-12">
      <h1 className="text-xl font-semibold tracking-tight">Siden findes ikke</h1>
      <p className="text-muted">Siden findes ikke, eller du har ikke adgang til den.</p>
      <Link href="/" className={buttonClass("secondary")}>
        Til forsiden
      </Link>
    </div>
  );
}
