import type { ReactNode } from "react";
import { money, percent, qty } from "@/lib/format";
import type { SalesLine, Totals } from "@/lib/types";

export interface ExtraLineColumn<T> {
  header: string;
  cell: (line: T) => ReactNode;
}

export function LinesTable<T extends SalesLine>({ lines, extra = [] }: { lines: T[]; extra?: ExtraLineColumn<T>[] }) {
  const byId = new Map(lines.map((l) => [l.id, l]));
  // Sub-items sit under their main line. Where sub-items are priced separately the main line shows their sum.
  const childSum = (id: string) => lines.filter((c) => c.parent_id === id).reduce((a, c) => a + Number(c.line_total), 0);
  let n = 0;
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
          {lines.map((l) => {
            const parent = l.parent_id ? byId.get(l.parent_id) : undefined;
            const included = !!parent && parent.pricing_mode !== "itemized";
            const heading = !parent && l.pricing_mode === "itemized" && lines.some((c) => c.parent_id === l.id);
            if (!parent) n += 1;
            return (
            <tr key={l.id} className={parent ? "bg-slate-50/50" : undefined}>
              <td className="px-3 py-2 text-slate-400">{parent ? "" : n}</td>
              <td className={parent ? "py-2 pl-8 pr-3" : "px-3 py-2"}>
                <p className="whitespace-pre-line text-slate-900">{parent ? "↳ " : ""}{l.description}</p>
                <p className="text-xs text-slate-500">{[l.item_code, l.item_type === "service" ? "Service" : l.item_type === "custom" ? "Custom" : "Product"].filter(Boolean).join(" · ")}</p>
              </td>
              <td className="px-3 py-2 text-right tabular">{qty(l.quantity)} {l.unit}</td>
              <td className="px-3 py-2 text-right tabular">{included ? <span className="text-xs italic text-slate-400">Price included</span> : heading ? <span className="text-xs italic text-slate-400">Sum of sub-items</span> : money(l.unit_price)}</td>
              <td className="px-3 py-2 text-right tabular">{!included && !heading && Number(l.discount_percent) ? percent(l.discount_percent) : "—"}</td>
              <td className="px-3 py-2 text-right tabular">{included || heading ? "—" : percent(l.tax_rate)}</td>
              <td className="px-3 py-2 text-right font-medium tabular">{included ? <span className="font-normal text-slate-400">Included</span> : money(heading ? childSum(l.id) : l.line_total)}</td>
              {extra.map((e) => <td key={e.header} className="px-3 py-2 text-right tabular">{e.cell(l)}</td>)}
            </tr>
            );
          })}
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
