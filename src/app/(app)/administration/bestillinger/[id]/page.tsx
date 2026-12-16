import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { NotesLog } from "@/components/notes-log";
import { OrderLines, OrderNotes } from "@/components/order-lines";
import { PrintButton } from "@/components/print-button";
import { buttonClass } from "@/components/styles";
import { formatDay, formatStamp } from "@/lib/datetime";
import { db } from "@/lib/db";
import { displayName } from "@/lib/events/view";
import { ORG } from "@/lib/org";
import { missingForReady, type Answers } from "@/lib/orders/answers";
import { shopProductUrl } from "@/lib/orders/basket";
import { computerText, deskText, productText } from "@/lib/orders/labels";
import { approvalTexts, findOrder } from "@/lib/orders/queries";
import type { Derived } from "@/lib/orders/shopping-list";
import { ORDER_STATUS_LABEL } from "@/lib/orders/status";
import { requireAdministration } from "@/lib/session";
import { addOrderNote, deleteOrderNote } from "../actions";
import { ShopBasket } from "../shop-basket";
import { StatusButtons } from "../status-buttons";

export const metadata = { title: "Computerbestilling · Bagscenen" };

/** The saved order, laid out to print on A4 ("Gem som PDF" in the print dialog). */
export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireAdministration();
  const { id } = await params;
  if (!z.cuid().safeParse(id).success) notFound();
  const order = await findOrder(user, id);
  if (!order) notFound();

  const a = order.answers as Answers;
  const d = order.derived as Derived | null;
  const missing = order.status === "DRAFT" && !order.anonymizedAt ? missingForReady(order) : [];
  // While it is being ordered: each line's product page, from today's catalog (the order keeps only the code).
  const ordering = order.status === "ORDERED" && !order.anonymizedAt && order.lines.length > 0;
  const paths = ordering
    ? new Map(
        (await db.catalogItem.findMany({ where: { code: { in: order.lines.map((l) => l.code) } }, select: { code: true, webshopPath: true } })).map((c) => [
          c.code,
          c.webshopPath,
        ]),
      )
    : null;

  return (
    <article className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <Link href="/administration/bestillinger" className="mr-auto text-xs text-muted hover:text-fg">
          ← Computerbestillinger
        </Link>
        {order.status === "DRAFT" && !order.anonymizedAt && (
          <Link href={`/administration/bestillinger/${id}/rediger`} className={buttonClass("secondary")}>
            Redigér
          </Link>
        )}
        <a href={`/administration/bestillinger/${id}/pdf`} className={buttonClass("secondary")}>
          Hent PDF
        </a>
        <PrintButton label="Print" />
      </div>

      <header className="space-y-1">
        <p className="text-xs text-muted">Computerbestilling · {ORDER_STATUS_LABEL[order.status]}</p>
        <h1 className="text-xl font-semibold tracking-tight">{order.employeeName ?? "Anonymiseret"}</h1>
        {!order.anonymizedAt && (
          <p className="text-sm text-muted">
            {[order.employeeId, order.employeeEmail, order.department].filter(Boolean).join(" · ")}
          </p>
        )}
      </header>

      {!order.anonymizedAt && <StatusButtons orderId={order.id} status={order.status} ready={missing.length === 0} />}

      <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
        {order.startDate && (
          <>
            <dt className="text-muted">Startdato</dt>
            <dd className="first-letter:uppercase">{formatDay(order.startDate)}</dd>
          </>
        )}
        {d && (
          <>
            <dt className="text-muted">Computer</dt>
            <dd>{computerText(a, d)}</dd>
            <dt className="text-muted">Ved skrivebordet</dt>
            <dd className="first-letter:uppercase">{deskText(a)}</dd>
          </>
        )}
      </dl>

      {paths && (
        <ShopBasket
          lines={order.lines.map((l) => ({
            id: l.id,
            name: productText(l),
            option: l.option,
            quantity: l.quantity,
            url: shopProductUrl(ORG.itShopUrl, paths.get(l.code)),
            checked: l.shopCheckedAt !== null,
          }))}
        />
      )}

      {d && (
        <section className="space-y-2">
          <h2 className="text-xs font-medium tracking-wide text-muted uppercase">Indkøbsliste til {ORG.itShop}</h2>
          <OrderLines lines={order.lines} totalOre={order.totalOre} />
        </section>
      )}

      <OrderNotes notes={order.notes} />

      {order.approvals.length > 0 && (
        <section className="space-y-1 text-sm break-inside-avoid">
          <h2 className="text-xs font-medium tracking-wide text-muted uppercase">Godkendelser</h2>
          <ul className="list-disc pl-5">
            {approvalTexts(order).map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </section>
      )}

      {order.comments && (
        <section className="space-y-1 text-sm break-inside-avoid">
          <h2 className="text-xs font-medium tracking-wide text-muted uppercase">Kommentarer</h2>
          <p className="whitespace-pre-line">{order.comments}</p>
        </section>
      )}

      {!order.anonymizedAt && (
        <div className="print:hidden">
          <NotesLog
            title="Noter"
            hint="Skriv, hvad der er sket med bestillingen – så kan en kollega tage over."
            placeholder="Fx: Bestilt i webshoppen 3/12, skærmen er i restordre"
            add={addOrderNote.bind(null, order.id)}
            remove={deleteOrderNote}
            canWrite
            notes={order.orderNotes.map((n) => ({
              id: n.id,
              author: displayName(n.author),
              when: formatStamp(n.createdAt),
              body: n.body,
              canDelete: n.authorId === user.id || user.role === "ADMIN",
            }))}
          />
        </div>
      )}

      <footer className="border-t border-line pt-2 text-xs text-muted">
        Oprettet af {order.createdBy && !order.createdBy.anonymizedAt ? `${order.createdBy.firstName} ${order.createdBy.lastName}` : "tidligere bruger"} · {formatStamp(order.createdAt)}
        {order.updatedAt > order.createdAt && <> · senest ændret {formatStamp(order.updatedAt)}</>}
      </footer>
    </article>
  );
}
