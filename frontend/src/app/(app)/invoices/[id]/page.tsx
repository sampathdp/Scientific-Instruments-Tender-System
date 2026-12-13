"use client";

import { useQuery } from "@tanstack/react-query";
import { BadgeCheck, FileMinus2, Wallet } from "lucide-react";
import Link from "next/link";
import { use } from "react";
import { z } from "zod";
import { AttachmentsCard } from "@/components/documents/attachments-card";
import { LinesTable, TotalsBox } from "@/components/documents/lines-table";
import { PdfButtons } from "@/components/documents/pdf-buttons";
import { InfoGrid } from "@/components/data/info-grid";
import { PageHeader } from "@/components/data/page-header";
import { ErrorState, LoadingBlock } from "@/components/data/states";
import { StatusBadge } from "@/components/data/status-badge";
import { ActionDialog } from "@/components/forms/action-dialog";
import { optDate, reqNumber, reqText } from "@/components/forms/schemas";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/components/auth/auth-provider";
import { apiGet, apiPost } from "@/lib/api";
import { date, datetime, money, today } from "@/lib/format";
import { useInvalidate } from "@/lib/hooks";
import type { One } from "@/lib/types";
import type { Invoice } from "@/lib/types-logistics";
import { humanize } from "@/lib/utils";

export default function InvoiceDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { can } = useAuth();
  const invalidate = useInvalidate();
  const { data: inv, error } = useQuery({ queryKey: ["invoices", id], queryFn: () => apiGet<One<Invoice>>(`/invoices/${id}`).then((r) => r.data) });
  if (error) return <ErrorState error={error} />;
  if (!inv) return <LoadingBlock rows={8} />;
  const a = inv.actions;
  const refresh = () => invalidate("invoices", "purchase-orders", "dashboard", "payments");

  return (
    <div className="space-y-5">
      <PageHeader
        back="/invoices"
        title={inv.number}
        meta={<StatusBadge status={inv.status} label={inv.status_label} />}
        description={<>{inv.customer?.name} · PO <Link className="text-teal-700 hover:underline" href={`/purchase-orders/${inv.purchase_order_id}`}>{inv.purchase_order?.number}</Link></>}
        actions={
          <>
            <PdfButtons url={`/invoices/${id}/pdf`} filename={`${inv.number}.pdf`} label="Invoice" />
            {a.issue && (
              <ActionDialog trigger={<Button size="sm"><BadgeCheck /> Issue invoice</Button>} title="Issue invoice"
                description="Once issued, the invoice is final and cannot be edited. Corrections are made with credit notes." submitLabel="Issue"
                onSubmit={() => apiPost(`/invoices/${id}/issue`).then(refresh)} successMessage="Invoice issued." />
            )}
            {a.record_payment && can("payments.manage") && (
              <Button size="sm" variant="navy" asChild>
                <Link href={`/payments/new?${new URLSearchParams({ customer_id: inv.customer_id, customer_label: inv.customer?.name ?? "", invoice: inv.id })}`}><Wallet /> Record payment</Link>
              </Button>
            )}
            {a.credit_note && (
              <ActionDialog
                trigger={<Button size="sm" variant="outline"><FileMinus2 /> Credit note</Button>}
                title="Issue credit note"
                description={`Reduces the amount due. Maximum: LKR ${money(inv.outstanding)} (the outstanding balance). Tax is apportioned automatically.`}
                fields={[
                  { name: "amount", label: "Credit amount incl. tax (LKR)", type: "number", required: true, min: "0" },
                  { name: "reason", label: "Reason", type: "textarea", required: true },
                  { name: "credit_date", label: "Credit date", type: "date" },
                ]}
                schema={z.object({ amount: reqNumber("Amount", 0, { gt: true, max: Number(inv.outstanding) }), reason: reqText("Reason", 500), credit_date: optDate })}
                defaultValues={{ credit_date: today() }}
                submitLabel="Issue credit note"
                onSubmit={(v) => apiPost(`/invoices/${id}/credit-notes`, v).then(refresh)}
                successMessage="Credit note issued."
              />
            )}
            {a.cancel && (
              <ActionDialog trigger={<Button size="sm" variant="ghost" className="text-red-700">Cancel invoice</Button>} title="Cancel invoice"
                description="Only invoices without payments or credit notes can be cancelled. The quantities become invoiceable again."
                fields={[{ name: "reason", label: "Reason", type: "textarea", required: true }]} schema={z.object({ reason: reqText("Reason", 500) })}
                submitLabel="Cancel invoice" onSubmit={(v) => apiPost(`/invoices/${id}/cancel`, v).then(refresh)} successMessage="Invoice cancelled." />
            )}
          </>
        }
      />
      {inv.status === "cancelled" && <div className="rounded-md border border-slate-200 bg-slate-50 px-4 py-2 text-sm text-slate-700">Cancelled {datetime(inv.cancelled_at)}: {inv.cancel_reason}</div>}
      {inv.status === "draft" && <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900">Draft: not yet sent to the customer and not counted in receivables until issued.</div>}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardContent>
            <InfoGrid items={[
              ["Customer", inv.customer && <Link className="text-teal-700 hover:underline" href={`/customers/${inv.customer.id}`}>{inv.customer.name}</Link>],
              ["Customer PO", inv.purchase_order?.customer_po_number],
              ["Delivery", inv.delivery ? <Link className="text-teal-700 hover:underline" href={`/deliveries/${inv.delivery.id}`}>{inv.delivery.number}</Link> : null],
              ["Invoice date", date(inv.invoice_date)],
              ["Due date", date(inv.due_date)],
              ["Payment terms", inv.payment_terms_days !== null ? `${inv.payment_terms_days} days` : null],
              ["Issued", inv.issued_at ? `${datetime(inv.issued_at)} · ${inv.issuer?.name ?? ""}` : null],
              ["Created by", inv.creator?.name],
              ["Billing address", <span key="b" className="whitespace-pre-line">{inv.customer?.billing_address}</span>],
            ]} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Balance</CardTitle></CardHeader>
          <CardContent>
            <dl className="space-y-1.5 text-sm">
              <div className="flex justify-between"><dt className="text-slate-500">Invoice total</dt><dd className="tabular">{money(inv.total)}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Paid</dt><dd className="tabular">− {money(inv.paid_amount)}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Credited</dt><dd className="tabular">− {money(inv.credited_amount)}</dd></div>
              <div className="flex justify-between border-t border-slate-200 pt-1.5 text-base font-semibold"><dt>Outstanding (LKR)</dt><dd className="tabular">{money(inv.outstanding)}</dd></div>
            </dl>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Lines</CardTitle></CardHeader>
        <LinesTable lines={inv.items ?? []} />
        <CardContent className="border-t border-slate-100">
          <TotalsBox totals={inv} extra={can("reports.financial") && inv.cost_total ? [["Cost of goods", money(inv.cost_total)], ["Gross profit", money(Number(inv.subtotal) - Number(inv.discount_total) - Number(inv.cost_total))]] : undefined} />
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Payments applied</CardTitle></CardHeader>
          <CardContent className="py-2">
            {(inv.allocations ?? []).length === 0 ? <p className="py-3 text-center text-xs text-slate-500">No payments yet.</p> : (
              <ul className="divide-y divide-slate-100">{inv.allocations?.map((al) => (
                <li key={al.id} className="flex items-center justify-between py-2 text-sm">
                  <span>{al.payment && <Link href={`/payments/${al.payment.id}`} className="font-medium text-teal-800 hover:underline">{al.payment.number}</Link>} <span className="text-xs text-slate-500">{al.payment ? `${date(al.payment.payment_date)} · ${humanize(al.payment.method)}${al.payment.bank_reference ? ` · ${al.payment.bank_reference}` : ""}` : ""}</span></span>
                  <span className="tabular">{money(al.amount)}</span>
                </li>))}</ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Credit notes</CardTitle></CardHeader>
          <CardContent className="py-2">
            {(inv.credit_notes ?? []).length === 0 ? <p className="py-3 text-center text-xs text-slate-500">No credit notes.</p> : (
              <ul className="divide-y divide-slate-100">{inv.credit_notes?.map((cn) => (
                <li key={cn.id} className="py-2 text-sm">
                  <p className="flex justify-between"><span className="font-medium">{cn.number}</span><span className="tabular">{money(cn.total)}</span></p>
                  <p className="text-xs text-slate-500">{date(cn.credit_date)} · {cn.reason}</p>
                </li>))}</ul>
            )}
          </CardContent>
        </Card>
      </div>
      <AttachmentsCard type="invoice" id={id} canManage={can("invoices.manage")} />
    </div>
  );
}
