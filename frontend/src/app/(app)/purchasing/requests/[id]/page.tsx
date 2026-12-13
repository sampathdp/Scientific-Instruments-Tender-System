"use client";

import { useQuery } from "@tanstack/react-query";
import { Check, Plus, ShoppingCart, X } from "lucide-react";
import Link from "next/link";
import { use } from "react";
import { InfoGrid } from "@/components/data/info-grid";
import { PageHeader } from "@/components/data/page-header";
import { ErrorState, LoadingBlock } from "@/components/data/states";
import { StatusBadge } from "@/components/data/status-badge";
import { ActionDialog } from "@/components/forms/action-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/components/auth/auth-provider";
import { apiGet, apiPost } from "@/lib/api";
import { date, money, qty } from "@/lib/format";
import { useInvalidate } from "@/lib/hooks";
import type { One } from "@/lib/types";
import { cn } from "@/lib/utils";

interface PRDetail {
  id: string; number: string; request_date: string; required_date: string | null; status: string; notes: string | null;
  purchase_order?: { id: string; number: string } | null;
  requester?: { name: string };
  items: { id: string; quantity: string; notes: string | null; product: { id: string; sku: string; name: string; unit: string } }[];
  supplier_quotations: { id: string; number: string; supplier_reference: string | null; quotation_date: string; valid_until: string | null; lead_time_days: number | null; status: string; total: string; supplier: { id: string; name: string } }[];
  supplier_purchase_orders: { id: string; number: string; status: string; total: string; supplier: { name: string } }[];
  comparison: { product_id: string; sku: string; product: string; quantity: string; offers: { supplier_quotation_id: string; supplier_quotation_number: string; supplier: string; unit_price: string; tax_rate: string; lead_time_days: number | null; status: string; is_best: boolean }[] }[];
}

export default function PurchaseRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { can } = useAuth();
  const invalidate = useInvalidate();
  const { data: pr, error } = useQuery({ queryKey: ["purchasing", "pr", id], queryFn: () => apiGet<One<PRDetail>>(`/purchasing/purchase-requests/${id}`).then((r) => r.data) });
  if (error) return <ErrorState error={error} />;
  if (!pr) return <LoadingBlock rows={6} />;
  const manage = can("purchasing.manage");
  const suppliers = [...new Map(pr.comparison.flatMap((c) => c.offers.map((o) => [o.supplier_quotation_id, o]))).values()];
  const decide = (sqId: string, decision: "accepted" | "rejected") => apiPost(`/purchasing/supplier-quotations/${sqId}/decision`, { decision }).then(() => invalidate("purchasing"));

  return (
    <div className="space-y-5">
      <PageHeader back="/purchasing" title={pr.number} meta={<StatusBadge status={pr.status} />}
        description={pr.purchase_order ? <>For customer PO <Link className="text-teal-700 hover:underline" href={`/purchase-orders/${pr.purchase_order.id}`}>{pr.purchase_order.number}</Link></> : "Stock replenishment"}
        actions={manage && <Button size="sm" asChild><Link href={`/purchasing/supplier-quotations/new?pr=${id}`}><Plus /> Record supplier quotation</Link></Button>} />
      <Card><CardContent>
        <InfoGrid cols={4} items={[["Requested", date(pr.request_date)], ["Required by", date(pr.required_date)], ["Requested by", pr.requester?.name], ["Notes", pr.notes]]} />
      </CardContent></Card>
      <Card>
        <CardHeader><CardTitle>Items</CardTitle></CardHeader>
        <CardContent className="py-2"><ul className="divide-y divide-slate-100">{pr.items.map((i) => (
          <li key={i.id} className="flex justify-between py-2 text-sm"><span>{i.product.sku} {i.product.name}</span><span className="tabular">{qty(i.quantity)} {i.product.unit}</span></li>
        ))}</ul></CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Supplier comparison</CardTitle><span className="text-xs text-slate-500">Lowest unit price per item is highlighted.</span></CardHeader>
        {suppliers.length === 0 ? <CardContent><p className="text-sm text-slate-500">No supplier quotations recorded yet.</p></CardContent> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">Item</th><th className="px-3 py-2 text-right font-medium">Qty</th>
                  {suppliers.map((s) => <th key={s.supplier_quotation_id} className="px-3 py-2 text-right font-medium">{s.supplier}<br /><span className="font-normal">{s.supplier_quotation_number}{s.lead_time_days !== null ? ` · ${s.lead_time_days} d` : ""}</span></th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pr.comparison.map((row) => (
                  <tr key={row.product_id}>
                    <td className="px-3 py-2">{row.sku} {row.product}</td><td className="px-3 py-2 text-right tabular">{qty(row.quantity)}</td>
                    {suppliers.map((s) => {
                      const o = row.offers.find((x) => x.supplier_quotation_id === s.supplier_quotation_id);
                      return <td key={s.supplier_quotation_id} className={cn("px-3 py-2 text-right tabular", o?.is_best && "bg-emerald-50 font-semibold text-emerald-800")}>{o ? money(o.unit_price) : "—"}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Card>
        <CardHeader><CardTitle>Supplier quotations</CardTitle></CardHeader>
        <CardContent className="py-2">
          {pr.supplier_quotations.length === 0 ? <p className="py-3 text-center text-xs text-slate-500">None yet.</p> : (
            <ul className="divide-y divide-slate-100">{pr.supplier_quotations.map((sq) => (
              <li key={sq.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span><Link href={`/purchasing/supplier-quotations/${sq.id}`} className="font-medium text-teal-800 hover:underline">{sq.number}</Link> <span className="text-xs text-slate-500">{sq.supplier.name} · {date(sq.quotation_date)}</span></span>
                <span className="flex items-center gap-2">
                  <StatusBadge status={sq.status} /><span className="tabular">{money(sq.total)}</span>
                  {manage && sq.status === "received" && (
                    <>
                      <ActionDialog trigger={<Button size="sm" variant="outline"><Check /> Accept</Button>} title={`Accept ${sq.number}`} description="Marks this quotation as the selected offer." submitLabel="Accept" onSubmit={() => decide(sq.id, "accepted")} successMessage="Quotation accepted." />
                      <ActionDialog trigger={<Button size="sm" variant="ghost"><X /> Reject</Button>} title={`Reject ${sq.number}`} submitLabel="Reject" destructive onSubmit={() => decide(sq.id, "rejected")} successMessage="Quotation rejected." />
                    </>
                  )}
                  {manage && sq.status === "accepted" && <Button size="sm" asChild><Link href={`/purchasing/orders/new?sq=${sq.id}`}><ShoppingCart /> Create supplier PO</Link></Button>}
                </span>
              </li>))}</ul>
          )}
        </CardContent>
      </Card>
      {pr.supplier_purchase_orders.length > 0 && (
        <Card>
          <CardHeader><CardTitle>Supplier purchase orders</CardTitle></CardHeader>
          <CardContent className="py-2"><ul className="divide-y divide-slate-100">{pr.supplier_purchase_orders.map((s) => (
            <li key={s.id} className="flex justify-between py-2 text-sm"><Link href={`/purchasing/orders/${s.id}`} className="font-medium text-teal-800 hover:underline">{s.number}</Link><span className="flex items-center gap-3"><span className="text-xs text-slate-500">{s.supplier.name}</span><StatusBadge status={s.status} /><span className="tabular">{money(s.total)}</span></span></li>
          ))}</ul></CardContent>
        </Card>
      )}
    </div>
  );
}
