import Link from "next/link";
import { emptyAnswers } from "@/lib/orders/answers";
import { catalogForForm, formChoices } from "@/lib/orders/queries";
import { requireAdministration } from "@/lib/session";
import { OrderForm } from "../order-form";

export const metadata = { title: "Ny computerbestilling · Bagscenen" };

export default async function NewOrderPage() {
  await requireAdministration();
  const catalog = await catalogForForm();
  const choices = await formChoices(catalog);
  return (
    <div className="space-y-6">
      <Link href="/administration/bestillinger" className="text-xs text-muted hover:text-fg">
        ← Computerbestillinger
      </Link>
      <h1 className="text-xl font-semibold tracking-tight">Ny computerbestilling</h1>
      <OrderForm
        orderId={null}
        catalog={catalog}
        {...choices}
        initial={{ employeeName: "", employeeId: "", employeeEmail: "", department: "", startDate: "", comments: "", answers: emptyAnswers }}
      />
    </div>
  );
}
