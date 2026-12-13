"use client";

import { Plus, Trash2 } from "lucide-react";
import { LookupSelect } from "@/components/forms/lookup-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { money } from "@/lib/format";

export interface PurchaseLine {
  key: string;
  product_id: string;
  label: string;
  quantity: string;
  price: string;
  tax_rate: string;
}

let seq = 0;
export const newPurchaseLine = (p: Partial<PurchaseLine> = {}): PurchaseLine => ({ key: `l${++seq}`, product_id: "", label: "", quantity: "1", price: "", tax_rate: "0", ...p });

/** Simple product/qty/price editor for purchasing documents. withPrice=false for purchase requests. */
export function PurchaseLinesEditor({ lines, onChange, withPrice = true, priceLabel = "Unit cost" }: { lines: PurchaseLine[]; onChange: (l: PurchaseLine[]) => void; withPrice?: boolean; priceLabel?: string }) {
  const update = (key: string, patch: Partial<PurchaseLine>) => onChange(lines.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const total = lines.reduce((s, l) => s + Number(l.quantity || 0) * Number(l.price || 0) * (1 + Number(l.tax_rate || 0) / 100), 0);
  return (
    <div>
      <div className="overflow-x-auto rounded-md border border-slate-200">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500">
            <tr>
              <th className="px-2 py-2 text-left font-medium">Product</th>
              <th className="w-28 px-2 py-2 text-right font-medium">Qty</th>
              {withPrice && <th className="w-36 px-2 py-2 text-right font-medium">{priceLabel} (LKR)</th>}
              {withPrice && <th className="w-24 px-2 py-2 text-right font-medium">Tax %</th>}
              {withPrice && <th className="w-36 px-2 py-2 text-right font-medium">Line total</th>}
              <th className="w-10" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {lines.map((l) => (
              <tr key={l.key}>
                <td className="px-2 py-2">
                  <LookupSelect compact type="products" value={l.product_id || null} selectedLabel={l.label || null}
                    onChange={(v, o) => {
                      const m = (o?.meta ?? {}) as { purchase_price?: string; tax_rate?: string };
                      update(l.key, { product_id: v ?? "", label: o ? `${o.hint ?? ""} ${o.label}`.trim() : "", price: l.price || String(Number(m.purchase_price ?? 0) || ""), tax_rate: String(Number(m.tax_rate ?? 0)) });
                    }} />
                </td>
                <td className="px-2 py-2"><Input value={l.quantity} onChange={(e) => update(l.key, { quantity: e.target.value })} inputMode="decimal" className="h-8 text-right text-xs" aria-label="Quantity" /></td>
                {withPrice && <td className="px-2 py-2"><Input value={l.price} onChange={(e) => update(l.key, { price: e.target.value })} inputMode="decimal" className="h-8 text-right text-xs" aria-label={priceLabel} /></td>}
                {withPrice && <td className="px-2 py-2"><Input value={l.tax_rate} onChange={(e) => update(l.key, { tax_rate: e.target.value })} inputMode="decimal" className="h-8 text-right text-xs" aria-label="Tax rate" /></td>}
                {withPrice && <td className="px-2 py-2 text-right text-xs tabular">{money(Number(l.quantity || 0) * Number(l.price || 0) * (1 + Number(l.tax_rate || 0) / 100))}</td>}
                <td className="px-1 py-2"><Button type="button" size="icon" variant="ghost" disabled={lines.length <= 1} onClick={() => onChange(lines.filter((x) => x.key !== l.key))} aria-label="Remove line"><Trash2 className="text-slate-400" /></Button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex items-center justify-between">
        <Button type="button" size="sm" variant="outline" onClick={() => onChange([...lines, newPurchaseLine()])}><Plus /> Add line</Button>
        {withPrice && <p className="text-sm">Estimated total <span className="font-semibold tabular">LKR {money(total)}</span> <span className="text-xs text-slate-500">(recalculated by the server)</span></p>}
      </div>
    </div>
  );
}

export function validateLines(lines: PurchaseLine[], withPrice: boolean): string | null {
  if (!lines.length) return "Add at least one line.";
  for (const [i, l] of lines.entries()) {
    if (!l.product_id) return `Line ${i + 1}: select a product.`;
    if (!(Number(l.quantity) > 0)) return `Line ${i + 1}: quantity must be greater than 0.`;
    if (withPrice && (l.price === "" || Number.isNaN(Number(l.price)) || Number(l.price) < 0)) return `Line ${i + 1}: enter a valid price.`;
    if (withPrice && (Number.isNaN(Number(l.tax_rate)) || Number(l.tax_rate) < 0 || Number(l.tax_rate) > 100)) return `Line ${i + 1}: tax must be 0–100.`;
  }
  return null;
}
