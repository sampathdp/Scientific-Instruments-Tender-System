"use client";

import { useQuery } from "@tanstack/react-query";
import { Archive, Pencil } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { use } from "react";
import { AttachmentsCard } from "@/components/documents/attachments-card";
import { InfoGrid, Stat } from "@/components/data/info-grid";
import { PageHeader } from "@/components/data/page-header";
import { ErrorState, LoadingBlock } from "@/components/data/states";
import { StatusBadge } from "@/components/data/status-badge";
import { ActionDialog } from "@/components/forms/action-dialog";
import type { Supplier } from "@/components/masters/supplier-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/components/auth/auth-provider";
import { apiDelete, apiGet } from "@/lib/api";
import { date, money } from "@/lib/format";
import { useInvalidate } from "@/lib/hooks";
import type { One } from "@/lib/types";

interface Row { id: string; number: string; total?: string; amount?: string; status?: string; quotation_date?: string; order_date?: string; invoice_date?: string; payment_date?: string; supplier_invoice_number?: string }
interface SupplierDetail extends Supplier {
  summary: { purchased: string; invoiced: string; paid: string; outstanding: string };
  recent_quotations: Row[];
  recent_purchase_orders: Row[];
  recent_invoices: Row[];
  recent_payments: Row[];
}

function List({ title, rows, href, dateKey }: { title: string; rows: Row[]; href?: (r: Row) => string; dateKey: keyof Row }) {
  return (
    <Card>
      <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
      <CardContent className="py-2">
        {rows.length === 0 ? <p className="py-3 text-center text-xs text-slate-500">None.</p> : (
          <ul className="divide-y divide-slate-100">{rows.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 py-2 text-sm">
              <span>{href ? <Link href={href(r)} className="font-medium text-teal-800 hover:underline">{r.number}</Link> : <span className="font-medium">{r.number}</span>} <span className="text-xs text-slate-500">{date(r[dateKey] as string)}{r.supplier_invoice_number ? ` · ${r.supplier_invoice_number}` : ""}</span></span>
              <span className="flex items-center gap-3">{r.status && <StatusBadge status={r.status} />}<span className="tabular">{money(r.total ?? r.amount)}</span></span>
            </li>))}</ul>
        )}
      </CardContent>
    </Card>
  );
}

export default function SupplierDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { can } = useAuth();
  const invalidate = useInvalidate();
  const { data: s, error } = useQuery({ queryKey: ["suppliers", id], queryFn: () => apiGet<One<SupplierDetail>>(`/suppliers/${id}`).then((r) => r.data) });
  if (error) return <ErrorState error={error} />;
  if (!s) return <LoadingBlock rows={6} />;
  return (
    <div className="space-y-5">
      <PageHeader back="/suppliers" title={s.name} meta={!s.is_active && <Badge>Inactive</Badge>} description={`${s.code}${s.country ? ` · ${s.country}` : ""}`}
        actions={can("suppliers.manage") && (
          <>
            <Button size="sm" variant="outline" asChild><Link href={`/suppliers/${id}/edit`}><Pencil /> Edit</Link></Button>
            <ActionDialog trigger={<Button size="sm" variant="ghost" className="text-red-700"><Archive /> Archive</Button>} title="Archive supplier"
              description="Archived suppliers are hidden from lists and lookups. Existing documents are kept." destructive submitLabel="Archive"
              onSubmit={async () => { await apiDelete(`/suppliers/${id}`); await invalidate("suppliers"); router.push("/suppliers"); }} successMessage="Supplier archived." />
          </>
        )} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Ordered (LKR)" value={money(s.summary.purchased)} />
        <Stat label="Invoiced (LKR)" value={money(s.summary.invoiced)} />
        <Stat label="Paid (LKR)" value={money(s.summary.paid)} />
        <Stat label="Payable (LKR)" value={money(s.summary.outstanding)} tone={Number(s.summary.outstanding) > 0 ? "warn" : "default"} />
      </div>
      <Card>
        <CardContent>
          <InfoGrid cols={4} items={[
            ["Contact", s.contact_person], ["Phone", s.phone], ["Email", s.email], ["Registration no.", s.registration_no],
            ["Payment terms", s.payment_terms_days !== null ? `${s.payment_terms_days} days` : null], ["Address", <span key="a" className="whitespace-pre-line">{s.address}</span>],
            ["Bank", [s.bank_name, s.bank_branch].filter(Boolean).join(", ")], ["Account", [s.bank_account_name, s.bank_account_no].filter(Boolean).join(" · ")], ["Notes", s.notes],
          ]} />
        </CardContent>
      </Card>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <List title="Supplier quotations" rows={s.recent_quotations} dateKey="quotation_date" />
        <List title="Supplier purchase orders" rows={s.recent_purchase_orders} dateKey="order_date" href={(r) => `/purchasing/orders/${r.id}`} />
        <List title="Supplier invoices" rows={s.recent_invoices} dateKey="invoice_date" />
        <List title="Payments made" rows={s.recent_payments} dateKey="payment_date" />
      </div>
      <AttachmentsCard type="supplier" id={id} canManage={can("suppliers.manage")} />
    </div>
  );
}
