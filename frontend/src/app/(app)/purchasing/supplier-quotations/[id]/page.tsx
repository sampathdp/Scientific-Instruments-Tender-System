"use client";

import { useQuery } from "@tanstack/react-query";
import { ShoppingCart } from "lucide-react";
import Link from "next/link";
import { use } from "react";
import { AttachmentsCard } from "@/components/documents/attachments-card";
import { InfoGrid } from "@/components/data/info-grid";
import { PageHeader } from "@/components/data/page-header";
import { ErrorState, LoadingBlock } from "@/components/data/states";
import { StatusBadge } from "@/components/data/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/components/auth/auth-provider";
import { apiGet } from "@/lib/api";
import { date, money, percent, qty } from "@/lib/format";
import type { One } from "@/lib/types";

interface SQDetail {
  id: string; number: string; supplier_reference: string | null; quotation_date: string; valid_until: string | null; lead_time_days: number | null; status: string;
  subtotal: string; tax_total: string; total: string; notes: string | null;
  supplier: { id: string; name: string; code: string }; purchase_request?: { id: string; number: string } | null;
  items: { id: string; description: string | null; quantity: string; unit_price: string; tax_rate: string; product: { sku: string; name: string; unit: string } }[];
}

export default function SupplierQuotationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { can } = useAuth();
  const { data: sq, error } = useQuery({ queryKey: ["purchasing", "sq", id], queryFn: () => apiGet<One<SQDetail>>(`/purchasing/supplier-quotations/${id}`).then((r) => r.data) });
  if (error) return <ErrorState error={error} />;
  if (!sq) return <LoadingBlock />;
  return (
    <div className="space-y-5">
      <PageHeader back={sq.purchase_request ? `/purchasing/requests/${sq.purchase_request.id}` : "/purchasing"} title={sq.number} meta={<StatusBadge status={sq.status} />} description={sq.supplier.name}
        actions={can("purchasing.manage") && sq.status !== "rejected" && <Button size="sm" asChild><Link href={`/purchasing/orders/new?sq=${id}`}><ShoppingCart /> Create supplier PO</Link></Button>} />
      <Card><CardContent>
        <InfoGrid cols={4} items={[["Supplier reference", sq.supplier_reference], ["Date", date(sq.quotation_date)], ["Valid until", date(sq.valid_until)], ["Lead time", sq.lead_time_days !== null ? `${sq.lead_time_days} days` : null], ["Request", sq.purchase_request?.number], ["Total (LKR)", money(sq.total)], ["Notes", sq.notes]]} />
      </CardContent></Card>
      <Card>
        <CardHeader><CardTitle>Items</CardTitle></CardHeader>
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-3 py-2 text-left font-medium">Product</th><th className="px-3 py-2 text-right font-medium">Qty</th><th className="px-3 py-2 text-right font-medium">Unit price</th><th className="px-3 py-2 text-right font-medium">Tax</th><th className="px-3 py-2 text-right font-medium">Total (excl. tax)</th></tr></thead>
          <tbody className="divide-y divide-slate-100">{sq.items.map((i) => (
            <tr key={i.id}><td className="px-3 py-2">{i.product.sku} {i.product.name}</td><td className="px-3 py-2 text-right tabular">{qty(i.quantity)} {i.product.unit}</td><td className="px-3 py-2 text-right tabular">{money(i.unit_price)}</td><td className="px-3 py-2 text-right tabular">{percent(i.tax_rate)}</td><td className="px-3 py-2 text-right tabular">{money(Number(i.quantity) * Number(i.unit_price))}</td></tr>
          ))}</tbody>
        </table>
      </Card>
      <AttachmentsCard type="supplier_quotation" id={id} canManage={can("purchasing.manage")} />
    </div>
  );
}
