"use client";

import { useQuery } from "@tanstack/react-query";
import { PackageCheck, Pencil, Receipt, Truck } from "lucide-react";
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
import { optDate, optNumber, optText, reqNumber, reqText } from "@/components/forms/schemas";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/components/auth/auth-provider";
import { apiGet, apiPost, apiPut } from "@/lib/api";
import { date, datetime, inputDate, money, qty } from "@/lib/format";
import { useInvalidate } from "@/lib/hooks";
import type { One, PurchaseOrder, PurchaseOrderItem } from "@/lib/types";
import { humanize } from "@/lib/utils";

function Progress({ label, value, total }: { label: string; value: number; total: number }) {
  const pct = total > 0 ? Math.min(100, Math.round((value / total) * 100)) : 0;
  return (
    <div>
      <div className="flex justify-between text-xs"><span className="text-slate-500">{label}</span><span className="tabular text-slate-700">{qty(value)} / {qty(total)} ({pct}%)</span></div>
      <div className="mt-1 h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-teal-600" style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

export default function PurchaseOrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { can } = useAuth();
  const invalidate = useInvalidate();
  const { data: po, error } = useQuery({ queryKey: ["purchase-orders", id], queryFn: () => apiGet<One<PurchaseOrder>>(`/purchase-orders/${id}`).then((r) => r.data) });
  if (error) return <ErrorState error={error} />;
  if (!po) return <LoadingBlock rows={8} />;
  const a = po.actions;
  const refresh = () => invalidate("purchase-orders", "dashboard", "inventory");
  const items = po.items ?? [];
  const productItems = items.filter((i) => i.item_type === "product");
  const itemOptions = (list: PurchaseOrderItem[]) => list.map((i) => ({ value: i.id, label: `${i.item_code} ${i.description} (remaining ${qty(i.remaining_to_deliver ?? 0)})` }));

  return (
    <div className="space-y-5">
      <PageHeader
        back="/purchase-orders"
        title={po.number}
        meta={<StatusBadge status={po.status} label={po.status_label} />}
        description={<>Customer PO {po.customer_po_number} · {po.customer?.name}</>}
        actions={
          <>
            <PdfButtons url={`/purchase-orders/${id}/pdf`} filename={`${po.number}.pdf`} label="Order confirmation" />
            {a.edit && (
              <ActionDialog
                trigger={<Button size="sm" variant="outline"><Pencil /> Edit</Button>}
                title="Edit purchase order details"
                description="Ordered items and prices are fixed once the PO is recorded."
                fields={[
                  { name: "customer_po_number", label: "Customer PO number", required: true },
                  { name: "delivery_deadline", label: "Delivery deadline", type: "date" },
                  { name: "payment_terms_days", label: "Payment terms (days)", type: "number", min: "0", max: "365" },
                  { name: "delivery_address", label: "Delivery address", type: "textarea" },
                  { name: "notes", label: "Notes", type: "textarea" },
                ]}
                schema={z.object({ customer_po_number: reqText("Customer PO number", 100), delivery_deadline: optDate, payment_terms_days: optNumber(0, 365), delivery_address: optText(1000), notes: optText(5000) })}
                defaultValues={{ customer_po_number: po.customer_po_number, delivery_deadline: inputDate(po.delivery_deadline), payment_terms_days: po.payment_terms_days ?? "", delivery_address: po.delivery_address ?? "", notes: po.notes ?? "" }}
                submitLabel="Save"
                onSubmit={(v) => apiPut(`/purchase-orders/${id}`, v).then(refresh)}
                successMessage="Purchase order updated."
              />
            )}
            {a.allowed_transitions.length > 0 && (
              <ActionDialog
                trigger={<Button size="sm" variant="outline">Change status</Button>}
                title="Change PO status"
                description="Delivery statuses are set automatically from confirmed deliveries."
                fields={[
                  { name: "status", label: "New status", type: "select", required: true, options: a.allowed_transitions },
                  { name: "note", label: "Note", type: "textarea" },
                ]}
                schema={z.object({ status: z.string().min(1, "Choose a status."), note: optText(500) })}
                submitLabel="Update"
                onSubmit={(v) => apiPost(`/purchase-orders/${id}/status`, v).then(refresh)}
                successMessage="Status updated."
              />
            )}
            {a.allocate && productItems.length > 0 && (
              <ActionDialog
                trigger={<Button size="sm" variant="outline"><PackageCheck /> Allocate stock</Button>}
                title="Reserve stock for this order"
                description="Allocated stock is held for this PO and released when delivered or if the PO is cancelled."
                fields={[
                  { name: "purchase_order_item_id", label: "Item", type: "select", required: true, options: itemOptions(productItems) },
                  { name: "location_id", label: "Location", type: "lookup", lookup: "locations", required: true },
                  { name: "quantity", label: "Quantity", type: "number", required: true, min: "0" },
                  { name: "notes", label: "Notes", type: "textarea" },
                ]}
                schema={z.object({ purchase_order_item_id: z.string().min(1, "Choose an item."), location_id: z.string().min(1, "Choose a location."), quantity: reqNumber("Quantity", 0, { gt: true }), notes: optText(500) })}
                submitLabel="Allocate"
                onSubmit={(v) => apiPost(`/purchase-orders/${id}/allocations`, v).then(refresh)}
                successMessage="Stock allocated."
              />
            )}
            {a.adjust && (
              <ActionDialog
                trigger={<Button size="sm" variant="outline">Authorise extra delivery</Button>}
                title="Authorise additional delivery quantity"
                description="Use when the customer agrees to receive more than ordered, for example to replace short-delivered or damaged units. This raises the deliverable quantity for one line."
                fields={[
                  { name: "purchase_order_item_id", label: "Item", type: "select", required: true, options: itemOptions(items) },
                  { name: "quantity", label: "Additional quantity", type: "number", required: true, min: "0" },
                  { name: "reason", label: "Reason", type: "textarea", required: true },
                ]}
                schema={z.object({ purchase_order_item_id: z.string().min(1, "Choose an item."), quantity: reqNumber("Quantity", 0, { gt: true }), reason: reqText("Reason", 500) })}
                submitLabel="Authorise"
                onSubmit={(v) => apiPost(`/purchase-orders/${id}/adjustments`, v).then(refresh)}
                successMessage="Additional quantity authorised."
              />
            )}
            {a.create_delivery && <Button size="sm" asChild><Link href={`/deliveries/new?po=${id}`}><Truck /> New delivery</Link></Button>}
            {a.create_invoice && <Button size="sm" variant="navy" asChild><Link href={`/invoices/new?po=${id}`}><Receipt /> New invoice</Link></Button>}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardContent>
            <InfoGrid items={[
              ["Customer", po.customer && <Link className="text-teal-700 hover:underline" href={`/customers/${po.customer.id}`}>{po.customer.name}</Link>],
              ["Source quotation", po.quotation ? <Link className="text-teal-700 hover:underline" href={`/quotations/${po.quotation.id}`}>{po.quotation.number}{po.quotation.revision ? ` Rev.${po.quotation.revision}` : ""}</Link> : "Direct order"],
              ["Tender", po.tender ? <Link className="text-teal-700 hover:underline" href={`/tenders/${po.tender.id}`}>{po.tender.reference_no}</Link> : null],
              ["PO date", date(po.po_date)],
              ["Delivery deadline", date(po.delivery_deadline)],
              ["Payment terms", po.payment_terms_days !== null ? `${po.payment_terms_days} days` : null],
              ["Salesperson", po.salesperson?.name],
              ["Created by", po.creator?.name],
              ["Delivery address", <span key="a" className="whitespace-pre-line">{po.delivery_address}</span>],
            ]} />
            {po.notes && <p className="mt-3 border-t border-slate-100 pt-3 text-sm text-slate-600">{po.notes}</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Fulfilment</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <Progress label="Delivered" value={po.fulfilment?.delivered ?? 0} total={po.fulfilment?.ordered ?? 0} />
            <Progress label="Invoiced" value={po.fulfilment?.invoiced ?? 0} total={po.fulfilment?.ordered ?? 0} />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Ordered items</CardTitle></CardHeader>
        <LinesTable
          lines={items}
          extra={[
            { header: "Delivered", cell: (l) => qty(l.delivered_quantity) },
            { header: "Remaining", cell: (l) => <span className={Number(l.remaining_to_deliver) > 0 ? "font-medium text-amber-700" : ""}>{qty(l.remaining_to_deliver)}</span> },
            { header: "Invoiced", cell: (l) => qty(l.invoiced_quantity) },
          ]}
        />
        <CardContent className="border-t border-slate-100"><TotalsBox totals={po} /></CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Deliveries</CardTitle></CardHeader>
          <CardContent className="py-2">
            {(po.deliveries ?? []).length === 0 ? <p className="py-3 text-center text-xs text-slate-500">No deliveries yet.</p> : (
              <ul className="divide-y divide-slate-100">{po.deliveries?.map((d) => (
                <li key={d.id} className="flex items-center justify-between py-2 text-sm">
                  <Link href={`/deliveries/${d.id}`} className="font-medium text-teal-800 hover:underline">{d.number}</Link>
                  <span className="flex items-center gap-3 text-xs text-slate-500">{d.delivered_date ? `Delivered ${date(d.delivered_date)}` : d.scheduled_date ? `Scheduled ${date(d.scheduled_date)}` : ""}<StatusBadge status={d.status} /></span>
                </li>))}</ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Invoices</CardTitle></CardHeader>
          <CardContent className="py-2">
            {(po.invoices ?? []).length === 0 ? <p className="py-3 text-center text-xs text-slate-500">No invoices yet.</p> : (
              <ul className="divide-y divide-slate-100">{po.invoices?.map((i) => (
                <li key={i.id} className="flex items-center justify-between py-2 text-sm">
                  <Link href={`/invoices/${i.id}`} className="font-medium text-teal-800 hover:underline">{i.number}</Link>
                  <span className="flex items-center gap-3"><StatusBadge status={i.status} /><span className="tabular">{money(i.total)}</span></span>
                </li>))}</ul>
            )}
          </CardContent>
        </Card>
        {(po.supplier_purchase_orders ?? []).length > 0 && (
          <Card>
            <CardHeader><CardTitle>Back-to-back supplier orders</CardTitle></CardHeader>
            <CardContent className="py-2">
              <ul className="divide-y divide-slate-100">{po.supplier_purchase_orders?.map((s) => (
                <li key={s.id} className="flex items-center justify-between py-2 text-sm">
                  <span><Link href={`/purchasing/orders/${s.id}`} className="font-medium text-teal-800 hover:underline">{s.number}</Link> <span className="text-xs text-slate-500">{s.supplier?.name}</span></span>
                  <StatusBadge status={s.status} />
                </li>))}</ul>
            </CardContent>
          </Card>
        )}
        {(po.allocations ?? []).length > 0 && (
          <Card>
            <CardHeader><CardTitle>Stock allocations</CardTitle></CardHeader>
            <CardContent className="py-2">
              <ul className="divide-y divide-slate-100">{po.allocations?.map((al) => (
                <li key={al.id} className="flex items-center justify-between py-2 text-sm">
                  <span>{al.product?.sku} {al.product?.name} <span className="text-xs text-slate-500">· {al.location?.name}</span></span>
                  <span className="tabular">{qty(al.quantity)}</span>
                </li>))}</ul>
            </CardContent>
          </Card>
        )}
        <Card>
          <CardHeader><CardTitle>Status history</CardTitle></CardHeader>
          <CardContent className="py-2">
            <ol className="space-y-2">{po.status_history?.map((h) => (
              <li key={h.id} className="text-sm">
                <span className="font-medium">{h.from_status ? `${humanize(h.from_status)} → ` : ""}{humanize(h.to_status)}</span>
                <span className="text-xs text-slate-500"> · {h.changed_by?.name ?? "System"} · {datetime(h.created_at)}</span>
                {h.note && <p className="text-xs text-slate-600">{h.note}</p>}
              </li>))}</ol>
          </CardContent>
        </Card>
      </div>
      <AttachmentsCard type="purchase_order" id={id} canManage={can("purchase_orders.manage")} />
    </div>
  );
}
