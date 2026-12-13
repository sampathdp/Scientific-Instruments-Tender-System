import type { ReactNode } from "react";
import { money, percent, qty } from "@/lib/format";
import type { SalesLine, Totals } from "@/lib/types";

export interface ExtraLineColumn<T> {
  header: string;
  cell: (line: T) => ReactNode;
}

export function LinesTable<T extends SalesLine>({ lines, extra = [] }: { lines: T[]; extra?: ExtraLineColumn<T>[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 text-xs text-slate-500">
          <tr>
            <th className="px-3 py-2 text-left font-medium">#</th>
            <th className="px-3 py-2 text-left font-medium">Item</th>
            <th className="px-3 py-2 text-right font-medium">Qty</th>
            <th className="px-3 py-2 text-right font-medium">Unit price</th>
            <th className="px-3 py-2 text-right font-medium">Disc.</th>
            <th className="px-3 py-2 text-right font-medium">Tax</th>
            <th className="px-3 py-2 text-right font-medium">Line total</th>
            {extra.map((e) => <th key={e.header} className="px-3 py-2 text-right font-medium">{e.header}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {lines.map((l, i) => (
            <tr key={l.id}>
              <td className="px-3 py-2 text-slate-400">{i + 1}</td>
              <td className="px-3 py-2">
                <p className="text-slate-900">{l.description}</p>
                <p className="text-xs text-slate-500">{l.item_code} · {l.item_type === "service" ? "Service" : "Product"}</p>
              </td>
              <td className="px-3 py-2 text-right tabular">{qty(l.quantity)} {l.unit}</td>
              <td className="px-3 py-2 text-right tabular">{money(l.unit_price)}</td>
              <td className="px-3 py-2 text-right tabular">{Number(l.discount_percent) ? percent(l.discount_percent) : "—"}</td>
              <td className="px-3 py-2 text-right tabular">{percent(l.tax_rate)}</td>
              <td className="px-3 py-2 text-right font-medium tabular">{money(l.line_total)}</td>
              {extra.map((e) => <td key={e.header} className="px-3 py-2 text-right tabular">{e.cell(l)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function TotalsBox({ totals, extra }: { totals: Totals; extra?: [string, ReactNode][] }) {
  return (
    <dl className="ml-auto w-full max-w-xs space-y-1.5 text-sm">
      <div className="flex justify-between"><dt className="text-slate-500">Subtotal</dt><dd className="tabular">{money(totals.subtotal)}</dd></div>
      <div className="flex justify-between"><dt className="text-slate-500">Discount{Number(totals.discount_percent) ? ` (incl. ${percent(totals.discount_percent)} doc.)` : ""}</dt><dd className="tabular">− {money(totals.discount_total)}</dd></div>
      <div className="flex justify-between"><dt className="text-slate-500">Tax</dt><dd className="tabular">{money(totals.tax_total)}</dd></div>
      <div className="flex justify-between border-t border-slate-200 pt-1.5 text-base font-semibold"><dt>Total (LKR)</dt><dd className="tabular">{money(totals.total)}</dd></div>
      {extra?.map(([label, value]) => (
        <div key={label} className="flex justify-between"><dt className="text-slate-500">{label}</dt><dd className="tabular">{value}</dd></div>
      ))}
    </dl>
  );
}
