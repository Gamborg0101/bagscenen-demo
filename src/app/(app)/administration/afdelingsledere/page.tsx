import { buttonClass } from "@/components/styles";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { deleteDepartmentHead } from "./actions";
import { AddHeadForm, EditHeadForm } from "./head-forms";

export const metadata = { title: "Afdelingsledere · Bagscenen" };

/** The department heads a secretary picks from when a MacBook has been approved. */
export default async function DepartmentHeadsPage() {
  await requireAdmin();
  const heads = await db.departmentHead.findMany({ orderBy: [{ active: "desc" }, { name: "asc" }] });

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight">Afdelingsledere</h1>
        <p className="text-sm text-muted">
          En MacBook kræver godkendelse fra en afdelingsleder. Sekretæren vælger, hvem der har godkendt, fra denne liste.
          Gemte bestillinger beholder det navn, de blev godkendt med.
        </p>
      </div>

      <AddHeadForm />

      {heads.length === 0 ? (
        <p className="text-sm text-muted">Ingen afdelingsledere endnu.</p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {heads.map((h) => (
            <li key={h.id} className={`flex flex-wrap items-center gap-2 py-3 ${h.active ? "" : "text-muted"}`}>
              <EditHeadForm id={h.id} name={h.name} department={h.department} active={h.active} />
              <form action={deleteDepartmentHead} className="ml-auto">
                <input type="hidden" name="id" value={h.id} />
                <button className={buttonClass("danger", "sm")} aria-label={`Slet ${h.name}`}>
                  Slet
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
