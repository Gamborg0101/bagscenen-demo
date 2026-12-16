import { z } from "zod";
import { gate } from "@/lib/areas";
import { formatDay, formatStamp } from "@/lib/datetime";
import { ORG } from "@/lib/org";
import type { Answers } from "@/lib/orders/answers";
import { computerText, deskText, productText } from "@/lib/orders/labels";
import { approvalTexts, findOrder } from "@/lib/orders/queries";
import { formatKr, type Derived } from "@/lib/orders/shopping-list";
import { ORDER_STATUS_LABEL } from "@/lib/orders/status";
import { renderPdf, type PdfBlock } from "@/lib/pdf/simple-pdf";
import { currentUser } from "@/lib/session";
import { attachmentHeader, sanitizeFilename } from "@/lib/techrider";

const notFound = () => new Response("Ikke fundet", { status: 404, headers: { "Cache-Control": "no-store" } });

/** "Hent PDF": the order as a file, for the same people who may see the order page (every secretary and ADMIN; orders are shared, see ordersFor). */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.cuid().safeParse(id).success) return notFound();
  const user = await currentUser();
  if (!user || gate(user, { area: "administration" }) !== "ok") return notFound();
  const order = await findOrder(user, id);
  if (!order) return notFound();

  const name = order.employeeName ?? "Anonymiseret";
  const a = order.answers as Answers;
  const d = order.derived as Derived | null;
  const blocks: PdfBlock[] = [
    { kind: "title", text: `Computerbestilling – ${name}` },
    { kind: "subtitle", text: `${ORDER_STATUS_LABEL[order.status]} · ${ORG.itShop}` },
    {
      kind: "pairs",
      rows: [
        [ORG.employeeIdLabel, order.employeeId ?? ""],
        ["E-mail", order.employeeEmail ?? ""],
        ["Institut / afdeling", order.department ?? ""],
        ["Startdato", order.startDate ? formatDay(order.startDate) : ""],
        ...(d ? ([["Computer", computerText(a, d)], ["Ved skrivebordet", deskText(a)]] as [string, string][]) : []),
      ].filter(([, v]) => v) as [string, string][],
    },
  ];
  if (d) {
    blocks.push(
      { kind: "heading", text: `Indkøbsliste til ${ORG.itShop}` },
      {
        kind: "table",
        // What to find in the shop and what to pick there; the reasons stay on screen (the PDF is for ordering).
        columns: [
          { label: "Produkt", width: 350 },
          { label: "Stk.", width: 35, align: "right" },
          { label: "Pris", width: 60, align: "right" },
          { label: "I alt", width: 65, align: "right" },
        ],
        rows: order.lines.map((l) => [
          l.option ? `${productText(l)}\nVælg: ${l.option}` : productText(l),
          String(l.quantity),
          formatKr(l.unitPriceOre),
          formatKr(l.lineTotalOre),
        ]),
        footer: ["I alt", "", "", formatKr(order.totalOre)],
      },
      { kind: "small", text: "Priserne er cirka-priser ekskl. moms." },
    );
  } else {
    blocks.push({ kind: "text", text: "Kladden er ikke færdig: indkøbslisten kommer, når alle spørgsmål er besvaret." });
  }
  if (order.notes.length > 0) blocks.push({ kind: "heading", text: "Vær opmærksom på" }, { kind: "list", items: order.notes });
  if (order.approvals.length > 0) blocks.push({ kind: "heading", text: "Godkendelser" }, { kind: "list", items: approvalTexts(order) });
  if (order.comments) blocks.push({ kind: "heading", text: "Kommentarer" }, { kind: "text", text: order.comments });
  const by = order.createdBy && !order.createdBy.anonymizedAt ? `${order.createdBy.firstName} ${order.createdBy.lastName}` : "tidligere bruger";
  blocks.push({ kind: "small", text: `Oprettet af ${by} · ${formatStamp(order.createdAt)}` });

  const pdf = renderPdf(blocks, { title: `Computerbestilling – ${name}`, footer: `Computerbestilling – ${name}` });
  return new Response(new Blob([new Uint8Array(pdf)], { type: "application/pdf" }), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": attachmentHeader(sanitizeFilename(`Computerbestilling ${name}`)),
      // Personal data: never cached anywhere.
      "Cache-Control": "no-store",
    },
  });
}
