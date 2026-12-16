import { productText } from "@/lib/orders/labels";
import { formatKr } from "@/lib/orders/shopping-list";

export type OrderLineView = {
  code: string;
  webshopName: string;
  option: string | null;
  included?: string | null;
  quantity: number;
  unitPriceOre: number;
  lineTotalOre: number;
  reason: string;
  available?: boolean;
};

/** The shopping list as a table: product (with webshop option and reason), quantity, prices. */
export function OrderLines({ lines, totalOre }: { lines: OrderLineView[]; totalOre: number }) {
  if (lines.length === 0) return <p className="text-muted">Der skal ikke bestilles noget.</p>;
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-fg text-left text-xs text-muted">
          <th className="py-1.5 pr-2 font-medium">Produkt</th>
          <th className="py-1.5 pr-2 text-right font-medium">Antal</th>
          <th className="hidden py-1.5 pr-2 text-right font-medium sm:table-cell print:table-cell">Stk.</th>
          <th className="py-1.5 text-right font-medium">I alt</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-line">
        {lines.map((l) => (
          <tr key={l.code} className="align-top break-inside-avoid">
            <td className="py-2 pr-2">
              <p className={l.available === false ? "text-danger" : "font-medium"}>
                {productText(l)}
                {l.available === false && " — findes ikke i kataloget"}
              </p>
              {l.option && <p className="text-xs">Vælg i webshoppen: {l.option}</p>}
              <p className="text-xs text-muted">{l.reason}</p>
            </td>
            <td className="py-2 pr-2 text-right tabular-nums">{l.quantity}</td>
            <td className="hidden py-2 pr-2 text-right whitespace-nowrap tabular-nums sm:table-cell print:table-cell">{formatKr(l.unitPriceOre)}</td>
            <td className="py-2 text-right whitespace-nowrap tabular-nums">{formatKr(l.lineTotalOre)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr className="border-t border-fg font-medium">
          <td className="py-2" colSpan={2}>
            I alt
          </td>
          <td className="hidden sm:table-cell print:table-cell" />
          <td className="py-2 text-right whitespace-nowrap tabular-nums">{formatKr(totalOre)}</td>
        </tr>
        <tr>
          <td colSpan={4} className="pt-1 text-xs text-muted">
            Priserne er cirka-priser ekskl. moms.
          </td>
        </tr>
      </tfoot>
    </table>
  );
}

export function OrderNotes({ notes }: { notes: string[] }) {
  if (notes.length === 0) return null;
  return (
    <div role="note" className="rounded-md border border-warn/50 p-3 text-sm break-inside-avoid">
      <p className="mb-1 font-medium text-warn">Vær opmærksom på</p>
      <ul className="list-disc space-y-1 pl-5">
        {notes.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
    </div>
  );
}
