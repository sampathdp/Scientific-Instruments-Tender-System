"use client";

import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Copy, FileCheck2, GitBranch, Pencil, Send, Undo2, XCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { z } from "zod";
import { AttachmentsCard } from "@/components/documents/attachments-card";
import { LinesTable, TotalsBox } from "@/components/documents/lines-table";
import { PdfButtons } from "@/components/documents/pdf-buttons";
import { InfoGrid } from "@/components/data/info-grid";
import { PageHeader } from "@/components/data/page-header";
import { ErrorState, LoadingBlock } from "@/components/data/states";
import { StatusBadge } from "@/components/data/status-badge";
import { ActionDialog } from "@/components/forms/action-dialog";
import { optText, reqText } from "@/components/forms/schemas";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { useAuth } from "@/components/auth/auth-provider";
import { apiGet, apiPost } from "@/lib/api";
import { date, datetime, money, qty } from "@/lib/format";
import { useInvalidate } from "@/lib/hooks";
import type { One, PurchaseOrder, Quotation } from "@/lib/types";
import { humanize } from "@/lib/utils";
import { useRouteParam } from "@/lib/route-param";

const reasonField = [{ name: "reason", label: "Reason", type: "textarea" as const, required: true }];
const reasonSchema = z.object({ reason: reqText("Reason", 500) });
const noteField = [{ name: "reason", label: "Note (optional)", type: "textarea" as const }];
const noteSchema = z.object({ reason: optText(500) });

interface RevisionSnapshot {
  revision: number;
  reason: string | null;
  status_at_snapshot: string;
  total: string;
  created_at: string;
  snapshot: { customer: string | null; tender: string | null; header: Record<string, unknown>; items: { id: string; item_code: string; description: string; quantity: string; unit_price: string; discount_percent: string; tax_rate: string; line_total: string }[] };
}

function RevisionDialog({ quotationId, revision, onClose }: { quotationId: string; revision: number | null; onClose: () => void }) {
  const { data } = useQuery({
    queryKey: ["quotations", quotationId, "revision", revision],
    queryFn: () => apiGet<One<RevisionSnapshot>>(`/quotations/${quotationId}/revisions/${revision}`).then((r) => r.data),
    enabled: revision !== null,
  });
  return (
    <Dialog open={revision !== null} onOpenChange={(o) => !o && onClose()}>
      {revision !== null && (
        <DialogContent title={`Revision ${revision} snapshot`} description="Read-only copy of the quotation as it was when this revision was recorded." wide>
          {!data ? <LoadingBlock rows={3} /> : (
            <div className="space-y-3 text-sm">
              <InfoGrid cols={4} items={[
                ["Customer", data.snapshot.customer], ["Tender", data.snapshot.tender], ["Status then", humanize(data.status_at_snapshot)], ["Total (LKR)", money(data.total)],
              ]} />
              <p className="text-xs text-slate-500">Reason: {data.reason ?? "—"} · recorded {datetime(data.created_at)}</p>
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-500"><tr><th className="px-2 py-1.5 text-left">Item</th><th className="px-2 py-1.5 text-right">Qty</th><th className="px-2 py-1.5 text-right">Unit price</th><th className="px-2 py-1.5 text-right">Disc %</th><th className="px-2 py-1.5 text-right">Total</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {data.snapshot.items.map((i) => (
                    <tr key={i.id}><td className="px-2 py-1.5">{i.item_code} {i.description}</td><td className="px-2 py-1.5 text-right">{qty(i.quantity)}</td><td className="px-2 py-1.5 text-right">{money(i.unit_price)}</td><td className="px-2 py-1.5 text-right">{qty(i.discount_percent)}</td><td className="px-2 py-1.5 text-right">{money(i.line_total)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </DialogContent>
      )}
    </Dialog>
  );
}

export default function QuotationDetailPage() {
  const id = useRouteParam("quotations");
  const router = useRouter();
  const { can } = useAuth();
  const invalidate = useInvalidate();
  const [revision, setRevision] = useState<number | null>(null);
  const { data: q, error } = useQuery({ queryKey: ["quotations", id], queryFn: () => apiGet<One<Quotation>>(`/quotations/${id}`).then((r) => r.data) });

  if (error) return <ErrorState error={error} />;
  if (!q) return <LoadingBlock rows={8} />;

  const done = () => invalidate("quotations", "tenders", "dashboard");
  const post = (path: string, body?: Record<string, unknown>) => apiPost(`/quotations/${id}/${path}`, body).then(done);
  const a = q.actions;

  return (
    <div className="space-y-5">
      <PageHeader
        back="/quotations"
        title={q.display_number}
        meta={<StatusBadge status={q.status} label={q.status_label} />}
        description={<>{q.customer?.name}{q.tender && <> · Tender <Link className="text-teal-700 hover:underline" href={`/tenders/${q.tender.id}`}>{q.tender.reference_no}</Link></>}</>}
        actions={
          <>
            <PdfButtons url={`/quotations/${id}/pdf`} filename={`${q.number}-R${q.revision}.pdf`} />
            {a.edit && <Button variant="outline" size="sm" asChild><Link href={`/quotations/${id}/edit`}><Pencil /> Edit</Link></Button>}
            {a.duplicate && (
              <ActionDialog trigger={<Button variant="outline" size="sm"><Copy /> Duplicate</Button>} title="Duplicate quotation"
                description="Creates a new draft quotation with the same customer and lines at current catalogue data." submitLabel="Duplicate"
                onSubmit={async () => { const r = await apiPost<One<Quotation>>(`/quotations/${id}/duplicate`); await done(); router.push(`/quotations/${r.data.id}`); }}
                successMessage="Draft copy created." />
            )}
            {a.request_approval && (
              <ActionDialog trigger={<Button size="sm"><Send /> Request approval</Button>} title="Request approval"
                description="Approvers will be notified. The quotation is locked for editing while pending." submitLabel="Request approval"
                onSubmit={() => post("request-approval")} successMessage="Sent for approval." />
            )}
            {a.approve && (
              <ActionDialog trigger={<Button size="sm"><CheckCircle2 /> Approve &amp; submit</Button>} title="Approve and submit to customer"
                description="Records your approval, snapshots this revision and marks it as submitted." fields={noteField} schema={noteSchema}
                submitLabel="Approve" onSubmit={(v) => apiPost(`/quotations/${id}/approval/approve`, v).then(done)} successMessage="Quotation approved and submitted." />
            )}
            {a.return_to_draft && (
              <ActionDialog trigger={<Button variant="outline" size="sm"><Undo2 /> Return to draft</Button>} title="Return to draft"
                fields={reasonField} schema={reasonSchema} submitLabel="Return" onSubmit={(v) => apiPost(`/quotations/${id}/approval/return`, v).then(done)} successMessage="Returned to draft." />
            )}
            {a.mark_under_evaluation && (
              <ActionDialog trigger={<Button variant="outline" size="sm">Under evaluation</Button>} title="Mark as under evaluation"
                description="The customer has opened the bids and is evaluating them." submitLabel="Update status" onSubmit={() => post("mark-under-evaluation")} successMessage="Status updated." />
            )}
            {a.mark_approved && (
              <ActionDialog trigger={<Button size="sm"><FileCheck2 /> Customer approved</Button>} title="Customer approved / awarded"
                description="Records the customer's acceptance. A linked tender is marked as awarded." fields={noteField} schema={noteSchema}
                submitLabel="Mark approved" onSubmit={(v) => apiPost(`/quotations/${id}/approval/mark-approved`, v).then(done)} successMessage="Quotation marked approved." />
            )}
            {a.mark_rejected && (
              <ActionDialog trigger={<Button variant="outline" size="sm"><XCircle /> Rejected</Button>} title="Mark as rejected"
                fields={reasonField} schema={reasonSchema} submitLabel="Mark rejected" onSubmit={(v) => post("mark-rejected", v)} successMessage="Marked as rejected." />
            )}
            {a.revise && (
              <ActionDialog trigger={<Button variant="outline" size="sm"><GitBranch /> New revision</Button>} title="Create a revision"
                description="The current version is kept as a read-only snapshot and a new draft revision is opened for editing." fields={reasonField} schema={reasonSchema}
                submitLabel="Create revision" onSubmit={(v) => post("revise", v)} successMessage="New revision opened." />
            )}
            {a.convert && (
              <ActionDialog
                trigger={<Button size="sm" variant="navy">Convert to customer PO</Button>}
                title="Convert to customer purchase order"
                description="Creates one customer PO from this approved quotation. A quotation can only be converted once."
                fields={[
                  { name: "customer_po_number", label: "Customer PO number", required: true },
                  { name: "po_date", label: "PO date", type: "date" },
                  { name: "delivery_deadline", label: "Delivery deadline", type: "date" },
                  { name: "payment_terms_days", label: "Payment terms (days)", type: "number", min: "0", max: "365" },
                  { name: "delivery_address", label: "Delivery address", type: "textarea" },
                ]}
                schema={z.object({ customer_po_number: reqText("Customer PO number", 100) }).passthrough()}
                submitLabel="Create PO"
                onSubmit={async (v) => {
                  const r = await apiPost<One<PurchaseOrder>>(`/quotations/${id}/convert`, v);
                  await invalidate("quotations", "purchase-orders", "dashboard");
                  router.push(`/purchase-orders/${r.data.id}`);
                }}
                successMessage="Customer PO created."
              />
            )}
            {a.cancel && (
              <ActionDialog trigger={<Button variant="ghost" size="sm" className="text-red-700">Cancel</Button>} title="Cancel quotation"
                fields={reasonField} schema={reasonSchema} submitLabel="Cancel quotation" onSubmit={(v) => post("cancel", v)} successMessage="Quotation cancelled." />
            )}
          </>
        }
      />

      {q.status_reason && ["rejected", "cancelled", "draft"].includes(q.status) && (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900">Note: {q.status_reason}</div>
      )}
      {q.purchase_order && (
        <div className="rounded-md border border-teal-200 bg-teal-50 px-4 py-2 text-sm text-teal-900">
          Converted to customer PO <Link href={`/purchase-orders/${q.purchase_order.id}`} className="font-medium underline">{q.purchase_order.number}</Link>.
        </div>
      )}

      <Card>
        <CardContent>
          <InfoGrid cols={4} items={[
            ["Customer", q.customer && <Link className="text-teal-700 hover:underline" href={`/customers/${q.customer.id}`}>{q.customer.name}</Link>],
            ["Contact", q.contact ? `${q.contact.name}${q.contact.designation ? `, ${q.contact.designation}` : ""}` : null],
            ["Salesperson", q.salesperson?.name],
            ["Quotation date", date(q.quotation_date)],
            ["Valid until", date(q.expiry_date)],
            ["Submission deadline", datetime(q.submission_deadline)],
            ["Approved by", q.approver ? `${q.approver.name} · ${datetime(q.approved_at)}` : null],
            ["Created by", q.creator?.name],
            ...(q.duplicated_from ? [["Duplicated from", q.duplicated_from.number] as [string, string]] : []),
          ]} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Line items</CardTitle></CardHeader>
        <LinesTable lines={q.items ?? []} />
        <CardContent className="border-t border-slate-100">
          <TotalsBox totals={q} extra={can("reports.financial") && q.cost_total ? [["Estimated cost", money(q.cost_total)], ["Estimated margin", money(Number(q.subtotal) - Number(q.discount_total) - Number(q.cost_total))]] : undefined} />
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Terms</CardTitle></CardHeader>
          <CardContent><p className="whitespace-pre-line text-sm text-slate-700">{q.terms || "Company default terms apply."}</p>
            {q.internal_notes && <p className="mt-3 whitespace-pre-line rounded bg-slate-50 p-2 text-xs text-slate-600">Internal: {q.internal_notes}</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Revision history</CardTitle></CardHeader>
          <CardContent className="py-2">
            {(q.revisions ?? []).length === 0 ? <p className="py-3 text-center text-xs text-slate-500">No snapshots yet. A snapshot is stored when the quotation is approved or revised.</p> : (
              <ul className="divide-y divide-slate-100">
                {q.revisions?.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <div>
                      <p className="font-medium">Rev. {r.revision} <span className="font-normal text-slate-500">· {humanize(r.status_at_snapshot)} · LKR {money(r.total)}</span></p>
                      <p className="text-xs text-slate-500">{r.reason ?? "—"} · {r.creator?.name} · {datetime(r.created_at)}</p>
                    </div>
                    <Button variant="outline" size="sm" onClick={() => setRevision(r.revision)}>View</Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <AttachmentsCard type="quotation" id={id} canManage={can("quotations.manage")} />
      <RevisionDialog quotationId={id} revision={revision} onClose={() => setRevision(null)} />
    </div>
  );
}
