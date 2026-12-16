import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { emptyAnswers, type AnswersInput } from "@/lib/orders/answers";
import { buttonClass } from "@/components/styles";
import { catalogForForm, findOrder, formChoices } from "@/lib/orders/queries";
import { requireAdministration } from "@/lib/session";
import { setOrderStatus } from "../../actions";
import { OrderForm } from "../../order-form";

export const metadata = { title: "Ret computerbestilling · Bagscenen" };

export default async function EditOrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ fra?: string }>;
}) {
  const user = await requireAdministration();
  const { id } = await params;
  const reopened = (await searchParams).fra === "klar";
  if (!z.cuid().safeParse(id).success) notFound();
  const order = await findOrder(user, id);
  // Only drafts can be changed; the rest is a record of what was ordered.
  if (!order || order.status !== "DRAFT" || order.anonymizedAt) notFound();

  // Stored as given while half-answered; normalised once complete (then "is there a computer" follows from deskComputer).
  // Answers saved before a question was added lack its key; the defaults fill it in.
  const a: AnswersInput = { ...emptyAnswers, ...(order.answers as Partial<AnswersInput>) };
  const catalog = await catalogForForm();
  const choices = await formChoices(catalog);
  return (
    <div className="space-y-6">
      <Link href={`/administration/bestillinger/${id}`} className="text-xs text-muted hover:text-fg">
        ← Bestillingen
      </Link>
      <h1 className="text-xl font-semibold tracking-tight">Ret computerbestilling</h1>
      {reopened && (
        <form action={setOrderStatus} className="space-y-2 rounded-md border border-line p-3 text-sm">
          <input type="hidden" name="orderId" value={id} />
          <input type="hidden" name="status" value="SUBMITTED" />
          <input type="hidden" name="then" value="order" />
          <p>
            Bestillingen er sat tilbage til kladde, så den kan rettes. Når du har gemt, så tryk “Markér klar til bestilling” igen.
          </p>
          <button className={buttonClass("secondary", "sm")}>Fortryd – den var klar til bestilling</button>
        </form>
      )}
      <OrderForm
        orderId={id}
        catalog={catalog}
        {...choices}
        initial={{
          employeeName: order.employeeName ?? "",
          employeeId: order.employeeId ?? "",
          employeeEmail: order.employeeEmail ?? "",
          department: order.department ?? "",
          startDate: order.startDate?.toISOString().slice(0, 10) ?? "",
          comments: order.comments ?? "",
          answers: order.derived === null ? a : { ...a, deskHasComputer: a.deskComputer !== null },
        }}
      />
    </div>
  );
}
