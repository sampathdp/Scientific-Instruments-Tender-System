"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { use } from "react";
import { InfoGrid } from "@/components/data/info-grid";
import { PageHeader } from "@/components/data/page-header";
import { ErrorState, LoadingBlock } from "@/components/data/states";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { apiGet } from "@/lib/api";
import { date, money, qty } from "@/lib/format";
import type { One } from "@/lib/types";

interface GrnDetail {
  id: string; number: string; received_date: string; supplier_delivery_ref: string | null; notes: string | null;
  supplier: { id: string; name: string }; supplier_purchase_order?: { id: string; number: string } | null; location?: { name: string } | null; receiver?: { name: string } | null;
  items: { id: string; quantity: string; unit_cost: string; batch_number: string | null; expiry_date: string | null; product: { id: string; sku: string; name: string; unit: string }; serials: { id: string; serial_number: string; status: string }[] }[];
}

export default function GoodsReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data: g, error } = useQuery({ queryKey: ["inventory", "grn", id], queryFn: () => apiGet<One<GrnDetail>>(`/inventory/goods-receipts/${id}`).then((r) => r.data) });
  if (error) return <ErrorState error={error} />;
  if (!g) return <LoadingBlock />;
  return (
    <div className="space-y-5">
      <PageHeader back="/inventory" title={g.number} description={`Goods received from ${g.supplier.name}`} />
      <Card><CardContent>
        <InfoGrid cols={4} items={[
          ["Received", date(g.received_date)],
          ["Supplier PO", g.supplier_purchase_order ? <Link key="s" href={`/purchasing/orders/${g.supplier_purchase_order.id}`} className="text-teal-700 hover:underline">{g.supplier_purchase_order.number}</Link> : null],
          ["Delivery ref.", g.supplier_delivery_ref], ["Location", g.location?.name], ["Received by", g.receiver?.name], ["Notes", g.notes],
        ]} />
      </CardContent></Card>
      <Card>
        <CardHeader><CardTitle>Items received</CardTitle></CardHeader>
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-3 py-2 text-left font-medium">Product</th><th className="px-3 py-2 text-right font-medium">Qty</th><th className="px-3 py-2 text-right font-medium">Unit cost</th><th className="px-3 py-2 text-left font-medium">Batch / serials</th></tr></thead>
          <tbody className="divide-y divide-slate-100">{g.items.map((i) => (
            <tr key={i.id} className="align-top">
              <td className="px-3 py-2"><Link href={`/products/${i.product.id}`} className="hover:underline">{i.product.sku} {i.product.name}</Link></td>
              <td className="px-3 py-2 text-right tabular">{qty(i.quantity)} {i.product.unit}</td>
              <td className="px-3 py-2 text-right tabular">{money(i.unit_cost)}</td>
              <td className="px-3 py-2 text-xs">
                {i.batch_number && <p>Batch {i.batch_number}{i.expiry_date ? ` · exp. ${date(i.expiry_date)}` : ""}</p>}
                {i.serials.length > 0 && <p className="font-mono text-slate-600">{i.serials.map((s) => s.serial_number).join(", ")}</p>}
                {!i.batch_number && i.serials.length === 0 && "—"}
              </td>
            </tr>))}</tbody>
        </table>
      </Card>
    </div>
  );
}
