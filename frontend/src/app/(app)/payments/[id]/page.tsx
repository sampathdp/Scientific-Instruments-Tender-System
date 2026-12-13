"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { use } from "react";
import { AttachmentsCard } from "@/components/documents/attachments-card";
import { PdfButtons } from "@/components/documents/pdf-buttons";
import { InfoGrid } from "@/components/data/info-grid";
import { PageHeader } from "@/components/data/page-header";
import { ErrorState, LoadingBlock } from "@/components/data/states";
import { StatusBadge } from "@/components/data/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/components/auth/auth-provider";
import { apiGet } from "@/lib/api";
import { date, datetime, money } from "@/lib/format";
import type { One } from "@/lib/types";
import type { Payment } from "@/lib/types-logistics";
import { humanize } from "@/lib/utils";

export default function PaymentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { can } = useAuth();
  const { data: p, error } = useQuery({ queryKey: ["payments", id], queryFn: () => apiGet<One<Payment>>(`/payments/${id}`).then((r) => r.data) });
  if (error) return <ErrorState error={error} />;
  if (!p) return <LoadingBlock rows={6} />;
  return (
    <div className="space-y-5">
      <PageHeader back="/payments" title={p.number} meta={<StatusBadge status={p.status} />} description={p.customer?.name}
        actions={<PdfButtons url={`/payments/${id}/receipt`} filename={`${p.number}.pdf`} label="Receipt" />} />
      <Card>
        <CardContent>
          <InfoGrid cols={4} items={[
            ["Customer", p.customer && <Link className="text-teal-700 hover:underline" href={`/customers/${p.customer.id}`}>{p.customer.name}</Link>],
            ["Payment date", date(p.payment_date)], ["Method", humanize(p.method)], ["Amount (LKR)", <span key="a" className="font-semibold">{money(p.amount)}</span>],
            ["Reference", p.bank_reference], ["Cheque no.", p.cheque_no], ["Bank", p.bank_name], ["Allocated (LKR)", money(p.allocated_amount)],
            ["Received by", p.receiver?.name], ["Recorded", datetime(p.created_at)], ["Notes", p.notes],
          ]} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Allocation</CardTitle></CardHeader>
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-4 py-2 text-left font-medium">Invoice</th><th className="px-4 py-2 text-left font-medium">Invoice date</th><th className="px-4 py-2 text-left font-medium">Status now</th><th className="px-4 py-2 text-right font-medium">Invoice total</th><th className="px-4 py-2 text-right font-medium">Applied (LKR)</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {p.allocations?.map((a) => (
              <tr key={a.id}>
                <td className="px-4 py-2"><Link href={`/invoices/${a.invoice_id}`} className="font-medium text-teal-800 hover:underline">{a.invoice?.number}</Link></td>
                <td className="px-4 py-2">{date(a.invoice?.invoice_date)}</td>
                <td className="px-4 py-2"><StatusBadge status={a.invoice?.status} /></td>
                <td className="px-4 py-2 text-right tabular">{money(a.invoice?.total)}</td>
                <td className="px-4 py-2 text-right tabular">{money(a.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <AttachmentsCard type="payment" id={id} canManage={can("payments.manage")} />
    </div>
  );
}
