"use client";

import { useQuery } from "@tanstack/react-query";
import { Wallet } from "lucide-react";
import Link from "next/link";
import { use } from "react";
import { z } from "zod";
import { AttachmentsCard } from "@/components/documents/attachments-card";
import { InfoGrid } from "@/components/data/info-grid";
import { PageHeader } from "@/components/data/page-header";
import { ErrorState, LoadingBlock } from "@/components/data/states";
import { StatusBadge } from "@/components/data/status-badge";
import { ActionDialog } from "@/components/forms/action-dialog";
import { optText, reqDate, reqNumber } from "@/components/forms/schemas";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/components/auth/auth-provider";
import { apiGet, apiPost } from "@/lib/api";
import { date, money, today } from "@/lib/format";
import { useInvalidate } from "@/lib/hooks";
import type { One } from "@/lib/types";
import { humanize } from "@/lib/utils";

interface SInv {
  id: string; number: string; supplier_invoice_number: string; invoice_date: string; due_date: string; subtotal: string; tax_total: string; total: string; paid_amount: string; outstanding: string; status: string; notes: string | null;
  supplier: { id: string; name: string; bank_name: string | null; bank_account_no: string | null };
  supplier_purchase_order?: { id: string; number: string; total: string } | null;
  payments: { id: string; number: string; payment_date: string; method: string; amount: string; reference: string | null }[];
  actions: { record_payment: boolean };
}

export default function SupplierInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { can } = useAuth();
  const invalidate = useInvalidate();
  const { data: s, error } = useQuery({ queryKey: ["purchasing", "sinv", id], queryFn: () => apiGet<One<SInv>>(`/purchasing/supplier-invoices/${id}`).then((r) => r.data) });
  if (error) return <ErrorState error={error} />;
  if (!s) return <LoadingBlock />;
  return (
    <div className="space-y-5">
      <PageHeader back="/purchasing" title={`${s.number}`} meta={<StatusBadge status={s.status} />} description={`${s.supplier.name} · supplier invoice ${s.supplier_invoice_number}`}
        actions={s.actions.record_payment && (
          <ActionDialog
            trigger={<Button size="sm"><Wallet /> Record payment</Button>}
            title="Pay supplier invoice"
            description={`Outstanding: LKR ${money(s.outstanding)}. Payments cannot exceed this amount.`}
            fields={[
              { name: "payment_date", label: "Payment date", type: "date", required: true },
              { name: "method", label: "Method", type: "select", options: [{ value: "bank_transfer", label: "Bank transfer" }, { value: "cheque", label: "Cheque" }, { value: "cash", label: "Cash" }, { value: "other", label: "Other" }], required: true },
              { name: "amount", label: "Amount (LKR)", type: "number", required: true, min: "0" },
              { name: "reference", label: "Reference" },
              { name: "notes", label: "Notes", type: "textarea" },
            ]}
            schema={z.object({ payment_date: reqDate("Payment date"), method: z.string().min(1, "Choose a method."), amount: reqNumber("Amount", 0, { gt: true, max: Number(s.outstanding) }), reference: optText(100), notes: optText(2000) })}
            defaultValues={{ payment_date: today(), method: "bank_transfer", amount: s.outstanding }}
            submitLabel="Record payment"
            onSubmit={(v) => apiPost(`/purchasing/supplier-invoices/${id}/payments`, v).then(() => invalidate("purchasing", "suppliers"))}
            successMessage="Supplier payment recorded."
          />
        )} />
      <Card><CardContent>
        <InfoGrid cols={4} items={[
          ["Supplier", <Link key="s" className="text-teal-700 hover:underline" href={`/suppliers/${s.supplier.id}`}>{s.supplier.name}</Link>],
          ["Supplier PO", s.supplier_purchase_order ? <Link key="p" className="text-teal-700 hover:underline" href={`/purchasing/orders/${s.supplier_purchase_order.id}`}>{s.supplier_purchase_order.number}</Link> : null],
          ["Invoice date", date(s.invoice_date)], ["Due", date(s.due_date)],
          ["Subtotal (LKR)", money(s.subtotal)], ["Tax (LKR)", money(s.tax_total)], ["Total (LKR)", money(s.total)], ["Outstanding (LKR)", <span key="o" className="font-semibold">{money(s.outstanding)}</span>],
          ["Pay to", [s.supplier.bank_name, s.supplier.bank_account_no].filter(Boolean).join(" · ")], ["Notes", s.notes],
        ]} />
      </CardContent></Card>
      <Card>
        <CardHeader><CardTitle>Payments</CardTitle></CardHeader>
        <CardContent className="py-2">{s.payments.length === 0 ? <p className="py-3 text-center text-xs text-slate-500">No payments yet.</p> : (
          <ul className="divide-y divide-slate-100">{s.payments.map((p) => <li key={p.id} className="flex justify-between py-2 text-sm"><span><span className="font-medium">{p.number}</span> <span className="text-xs text-slate-500">{date(p.payment_date)} · {humanize(p.method)}{p.reference ? ` · ${p.reference}` : ""}</span></span><span className="tabular">{money(p.amount)}</span></li>)}</ul>
        )}</CardContent>
      </Card>
      <AttachmentsCard type="supplier_invoice" id={id} canManage={can("supplier_payments.manage")} />
    </div>
  );
}
