"use client";

import { useQuery } from "@tanstack/react-query";
import { FilePlus2, Pencil } from "lucide-react";
import Link from "next/link";
import { use } from "react";
import { z } from "zod";
import { AttachmentsCard } from "@/components/documents/attachments-card";
import { InfoGrid } from "@/components/data/info-grid";
import { PageHeader } from "@/components/data/page-header";
import { ErrorState, LoadingBlock } from "@/components/data/states";
import { StatusBadge } from "@/components/data/status-badge";
import { ActionDialog } from "@/components/forms/action-dialog";
import { optNumber, optText } from "@/components/forms/schemas";
import type { Tender } from "@/components/sales/tender-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/components/auth/auth-provider";
import { apiGet, apiPost } from "@/lib/api";
import { date, datetime, money } from "@/lib/format";
import { useInvalidate } from "@/lib/hooks";
import type { One } from "@/lib/types";

export default function TenderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { can } = useAuth();
  const invalidate = useInvalidate();
  const { data: t, error } = useQuery({ queryKey: ["tenders", id], queryFn: () => apiGet<One<Tender>>(`/tenders/${id}`).then((r) => r.data) });
  if (error) return <ErrorState error={error} />;
  if (!t) return <LoadingBlock rows={6} />;

  const closed = ["awarded", "lost", "cancelled"].includes(t.status);
  const newQuoteHref = `/quotations/new?${new URLSearchParams({ customer_id: t.customer_id, customer_label: t.customer?.name ?? "", tender_id: t.id, tender_label: t.reference_no })}`;

  return (
    <div className="space-y-5">
      <PageHeader
        back="/tenders"
        title={t.reference_no}
        meta={<StatusBadge status={t.status} label={t.status_label} />}
        description={`${t.number} · ${t.title}`}
        actions={
          <>
            {can("quotations.manage") && !closed && <Button size="sm" variant="outline" asChild><Link href={newQuoteHref}><FilePlus2 /> New quotation</Link></Button>}
            {can("tenders.manage") && !closed && <Button size="sm" variant="outline" asChild><Link href={`/tenders/${id}/edit`}><Pencil /> Edit</Link></Button>}
            {t.allowed_transitions.length > 0 && (
              <ActionDialog
                trigger={<Button size="sm">Change status</Button>}
                title="Change tender status"
                description="Awarding is normally recorded automatically when the linked quotation is marked approved."
                fields={[
                  { name: "status", label: "New status", type: "select", required: true, options: t.allowed_transitions },
                  { name: "awarded_value", label: "Awarded value (LKR, when awarded)", type: "number", min: "0" },
                  { name: "notes", label: "Outcome notes", type: "textarea" },
                ]}
                schema={z.object({ status: z.string().min(1, "Choose a status."), awarded_value: optNumber(0), notes: optText(2000) })}
                submitLabel="Update status"
                onSubmit={(v) => apiPost(`/tenders/${id}/status`, v).then(() => invalidate("tenders", "dashboard"))}
                successMessage="Tender status updated."
              />
            )}
          </>
        }
      />
      <Card>
        <CardContent>
          <InfoGrid cols={4} items={[
            ["Customer", t.customer && <Link className="text-teal-700 hover:underline" href={`/customers/${t.customer.id}`}>{t.customer.name}</Link>],
            ["Closing deadline", datetime(t.deadline)],
            ["Bid opening", datetime(t.opening_date)],
            ["Planned submission", date(t.submission_date)],
            ["Estimated value (LKR)", money(t.estimated_value)],
            ["Bid security (LKR)", money(t.bid_security_amount)],
            ["Awarded value (LKR)", t.awarded_value ? money(t.awarded_value) : null],
            ["Salesperson", t.salesperson?.name],
            ["Status changed", datetime(t.status_changed_at)],
            ["Outcome notes", t.outcome_notes],
          ]} />
          {t.description && <p className="mt-4 whitespace-pre-line border-t border-slate-100 pt-3 text-sm text-slate-700">{t.description}</p>}
        </CardContent>
      </Card>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Quotations</CardTitle></CardHeader>
          <CardContent className="py-2">
            {(t.quotations ?? []).length === 0 ? <p className="py-3 text-center text-xs text-slate-500">No quotations linked yet.</p> : (
              <ul className="divide-y divide-slate-100">
                {t.quotations?.map((q) => (
                  <li key={q.id} className="flex items-center justify-between py-2 text-sm">
                    <Link href={`/quotations/${q.id}`} className="font-medium text-teal-800 hover:underline">{q.number}{q.revision ? ` Rev.${q.revision}` : ""}</Link>
                    <span className="flex items-center gap-3"><StatusBadge status={q.status} /><span className="tabular">{money(q.total)}</span></span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Customer purchase orders</CardTitle></CardHeader>
          <CardContent className="py-2">
            {(t.purchase_orders ?? []).length === 0 ? <p className="py-3 text-center text-xs text-slate-500">No purchase orders yet.</p> : (
              <ul className="divide-y divide-slate-100">
                {t.purchase_orders?.map((p) => (
                  <li key={p.id} className="flex items-center justify-between py-2 text-sm">
                    <Link href={`/purchase-orders/${p.id}`} className="font-medium text-teal-800 hover:underline">{p.number} <span className="font-normal text-slate-500">({p.customer_po_number})</span></Link>
                    <span className="flex items-center gap-3"><StatusBadge status={p.status} /><span className="tabular">{money(p.total)}</span></span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
      <AttachmentsCard type="tender" id={id} canManage={can("tenders.manage")} />
    </div>
  );
}
