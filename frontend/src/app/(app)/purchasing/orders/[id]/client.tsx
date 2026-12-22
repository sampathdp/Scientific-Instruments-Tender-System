"use client";

import { useQuery } from "@tanstack/react-query";
import { FileInput, PackagePlus, Send } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { AttachmentsCard } from "@/components/documents/attachments-card";
import { PdfButtons } from "@/components/documents/pdf-buttons";
import { InfoGrid } from "@/components/data/info-grid";
import { PageHeader } from "@/components/data/page-header";
import { ErrorState, LoadingBlock } from "@/components/data/states";
import { StatusBadge } from "@/components/data/status-badge";
import { ActionDialog } from "@/components/forms/action-dialog";
import { optNumber, optText, reqDate, reqNumber, reqText } from "@/components/forms/schemas";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/components/auth/auth-provider";
import { apiGet, apiPost, errorMessage } from "@/lib/api";
import { date, daysFromToday, money, percent, qty, today } from "@/lib/format";
import { useInvalidate } from "@/lib/hooks";
import type { One } from "@/lib/types";
import { useRouteParam } from "@/lib/route-param";

interface SPOItem { id: string; product_id: string; description: string | null; quantity: string; received_quantity: string; unit_cost: string; tax_rate: string; tax_amount: string; line_total: string; product: { id: string; sku: string; name: string; unit: string; is_serialized: boolean } }
interface SPODetail {
  id: string; number: string; status: string; status_label: string; order_date: string; expected_date: string | null; issued_at: string | null; notes: string | null;
  subtotal: string; tax_total: string; total: string;
  supplier: { id: string; name: string; code: string; email: string | null; phone: string | null };
  supplier_quotation?: { id: string; number: string } | null; purchase_request?: { id: string; number: string } | null; purchase_order?: { id: string; number: string } | null;
  location?: { id: string; name: string } | null;
  items: SPOItem[];
  goods_receipts: { id: string; number: string; received_date: string; supplier_delivery_ref: string | null }[];
  supplier_invoices: { id: string; number: string; supplier_invoice_number: string; total: string; paid_amount: string; status: string }[];
  actions: { issue: boolean; cancel: boolean; close: boolean; receive: boolean; record_invoice: boolean };
}

function ReceiveDialog({ spo, onDone }: { spo: SPODetail; onDone: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const outstanding = (i: SPOItem) => Math.max(0, Number(i.quantity) - Number(i.received_quantity));
  const [qtys, setQtys] = useState<Record<string, string>>({});
  const [serials, setSerials] = useState<Record<string, string>>({});
  const [batch, setBatch] = useState<Record<string, string>>({});
  const [meta, setMeta] = useState({ received_date: today(), supplier_delivery_ref: "", notes: "" });

  const start = () => {
    setQtys(Object.fromEntries(spo.items.map((i) => [i.id, String(outstanding(i))])));
    setOpen(true);
  };

  const submit = async () => {
    const items = spo.items.filter((i) => Number(qtys[i.id] || 0) > 0).map((i) => ({
      supplier_purchase_order_item_id: i.id, quantity: qtys[i.id], batch_number: batch[i.id] || null,
      serial_numbers: i.product.is_serialized ? (serials[i.id] ?? "").split(/[\n,]+/).map((s) => s.trim()).filter(Boolean) : undefined,
    }));
    if (!items.length) { toast.error("Enter a received quantity for at least one line."); return; }
    for (const it of items) {
      const line = spo.items.find((i) => i.id === it.supplier_purchase_order_item_id)!;
      if (Number(it.quantity) > outstanding(line)) { toast.error(`${line.product.sku}: cannot receive more than ${qty(outstanding(line))}.`); return; }
      if (line.product.is_serialized && it.serial_numbers?.length !== Number(it.quantity)) { toast.error(`${line.product.sku}: enter exactly ${qty(it.quantity)} serial numbers.`); return; }
    }
    setBusy(true);
    try {
      await apiPost(`/purchasing/supplier-purchase-orders/${spo.id}/receive`, { ...meta, supplier_delivery_ref: meta.supplier_delivery_ref || null, notes: meta.notes || null, items });
      await onDone();
      toast.success("Goods received and posted to stock.");
      setOpen(false);
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button size="sm" onClick={start}><PackagePlus /> Receive goods</Button>
      <DialogContent title="Goods received note" description="Received quantities are added to stock at the supplier PO cost (weighted average). Partial receipts are allowed." wide>
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5"><Label htmlFor="grd">Received on</Label><Input id="grd" type="date" value={meta.received_date} max={today()} onChange={(e) => setMeta({ ...meta, received_date: e.target.value })} /></div>
            <div className="space-y-1.5"><Label htmlFor="grr">Supplier delivery ref.</Label><Input id="grr" value={meta.supplier_delivery_ref} onChange={(e) => setMeta({ ...meta, supplier_delivery_ref: e.target.value })} /></div>
            <div className="space-y-1.5"><Label htmlFor="grn">Notes</Label><Input id="grn" value={meta.notes} onChange={(e) => setMeta({ ...meta, notes: e.target.value })} /></div>
          </div>
          {spo.items.map((i) => (
            <div key={i.id} className="rounded-md border border-slate-200 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium">{i.product.sku} {i.product.name}</p>
                <p className="text-xs text-slate-500">Ordered {qty(i.quantity)} · received {qty(i.received_quantity)} · outstanding {qty(outstanding(i))}</p>
              </div>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                <Input value={qtys[i.id] ?? ""} onChange={(e) => setQtys({ ...qtys, [i.id]: e.target.value })} inputMode="decimal" disabled={outstanding(i) <= 0} className="h-8 text-xs" aria-label={`Received quantity for ${i.product.sku}`} />
                <Input value={batch[i.id] ?? ""} onChange={(e) => setBatch({ ...batch, [i.id]: e.target.value })} placeholder="Batch / lot no." className="h-8 text-xs" aria-label="Batch number" />
              </div>
              {i.product.is_serialized && outstanding(i) > 0 && (
                <Textarea value={serials[i.id] ?? ""} onChange={(e) => setSerials({ ...serials, [i.id]: e.target.value })} rows={2} className="mt-2 text-xs"
                  placeholder="Serial numbers, one per line or comma-separated (one per unit received)" aria-label={`Serial numbers for ${i.product.sku}`} />
              )}
            </div>
          ))}
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={submit} loading={busy}>Post goods receipt</Button></div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function SupplierPoPage() {
  const id = useRouteParam("orders");
  const { can } = useAuth();
  const invalidate = useInvalidate();
  const { data: spo, error } = useQuery({ queryKey: ["purchasing", "spo", id], queryFn: () => apiGet<One<SPODetail>>(`/purchasing/supplier-purchase-orders/${id}`).then((r) => r.data) });
  if (error) return <ErrorState error={error} />;
  if (!spo) return <LoadingBlock rows={6} />;
  const a = spo.actions;
  const refresh = () => invalidate("purchasing", "inventory", "products", "dashboard");
  const status = (s: string) => apiPost(`/purchasing/supplier-purchase-orders/${id}/status`, { status: s }).then(refresh);

  return (
    <div className="space-y-5">
      <PageHeader back="/purchasing" title={spo.number} meta={<StatusBadge status={spo.status} label={spo.status_label} />} description={spo.supplier.name}
        actions={
          <>
            <PdfButtons url={`/purchasing/supplier-purchase-orders/${id}/pdf`} filename={`${spo.number}.pdf`} label="Supplier PO" />
            {a.issue && <ActionDialog trigger={<Button size="sm"><Send /> Issue to supplier</Button>} title="Issue supplier PO" description="Locks the order and allows goods to be received against it." submitLabel="Issue" onSubmit={() => status("issued")} successMessage="Supplier PO issued." />}
            {a.receive && <ReceiveDialog spo={spo} onDone={refresh} />}
            {a.record_invoice && (
              <ActionDialog
                trigger={<Button size="sm" variant="outline"><FileInput /> Record supplier invoice</Button>}
                title="Record supplier invoice"
                description={`Supplier PO total: LKR ${money(spo.total)}. Invoices cannot exceed the PO value; duplicate supplier invoice numbers are rejected.`}
                fields={[
                  { name: "supplier_invoice_number", label: "Supplier invoice number", required: true },
                  { name: "invoice_date", label: "Invoice date", type: "date", required: true },
                  { name: "due_date", label: "Due date", type: "date", required: true },
                  { name: "subtotal", label: "Subtotal excl. tax (LKR)", type: "number", required: true, min: "0" },
                  { name: "tax_total", label: "Tax (LKR)", type: "number", min: "0" },
                  { name: "notes", label: "Notes", type: "textarea" },
                ]}
                schema={z.object({ supplier_invoice_number: reqText("Supplier invoice number", 100), invoice_date: reqDate("Invoice date"), due_date: reqDate("Due date"), subtotal: reqNumber("Subtotal", 0, { gt: true }), tax_total: optNumber(0), notes: optText(2000) })}
                defaultValues={{ invoice_date: today(), due_date: daysFromToday(30), subtotal: spo.subtotal, tax_total: spo.tax_total }}
                submitLabel="Record invoice"
                onSubmit={(v) => apiPost("/purchasing/supplier-invoices", { ...v, supplier_id: spo.supplier.id, supplier_purchase_order_id: spo.id }).then(refresh)}
                successMessage="Supplier invoice recorded."
              />
            )}
            {a.close && <ActionDialog trigger={<Button size="sm" variant="outline">Close</Button>} title="Close supplier PO" description="No further receipts will be accepted." submitLabel="Close PO" onSubmit={() => status("closed")} successMessage="Supplier PO closed." />}
            {a.cancel && <ActionDialog trigger={<Button size="sm" variant="ghost" className="text-red-700">Cancel</Button>} title="Cancel supplier PO" destructive submitLabel="Cancel PO" onSubmit={() => status("cancelled")} successMessage="Supplier PO cancelled." />}
          </>
        } />
      <Card><CardContent>
        <InfoGrid cols={4} items={[
          ["Supplier", <Link key="s" className="text-teal-700 hover:underline" href={`/suppliers/${spo.supplier.id}`}>{spo.supplier.name}</Link>],
          ["Order date", date(spo.order_date)], ["Expected", date(spo.expected_date)], ["Receive into", spo.location?.name],
          ["Supplier quotation", spo.supplier_quotation ? <Link key="q" className="text-teal-700 hover:underline" href={`/purchasing/supplier-quotations/${spo.supplier_quotation.id}`}>{spo.supplier_quotation.number}</Link> : null],
          ["Purchase request", spo.purchase_request ? <Link key="r" className="text-teal-700 hover:underline" href={`/purchasing/requests/${spo.purchase_request.id}`}>{spo.purchase_request.number}</Link> : null],
          ["Customer PO", spo.purchase_order ? <Link key="p" className="text-teal-700 hover:underline" href={`/purchase-orders/${spo.purchase_order.id}`}>{spo.purchase_order.number}</Link> : "Stock"],
          ["Notes", spo.notes],
        ]} />
      </CardContent></Card>
      <Card>
        <CardHeader><CardTitle>Items</CardTitle></CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-3 py-2 text-left font-medium">Product</th><th className="px-3 py-2 text-right font-medium">Ordered</th><th className="px-3 py-2 text-right font-medium">Received</th><th className="px-3 py-2 text-right font-medium">Unit cost</th><th className="px-3 py-2 text-right font-medium">Tax</th><th className="px-3 py-2 text-right font-medium">Line total</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{spo.items.map((i) => (
              <tr key={i.id}>
                <td className="px-3 py-2">{i.product.sku} {i.product.name}</td><td className="px-3 py-2 text-right tabular">{qty(i.quantity)}</td>
                <td className={`px-3 py-2 text-right tabular ${Number(i.received_quantity) < Number(i.quantity) ? "text-amber-700" : "text-emerald-700"}`}>{qty(i.received_quantity)}</td>
                <td className="px-3 py-2 text-right tabular">{money(i.unit_cost)}</td><td className="px-3 py-2 text-right tabular">{percent(i.tax_rate)}</td><td className="px-3 py-2 text-right tabular">{money(i.line_total)}</td>
              </tr>))}</tbody>
          </table>
        </div>
        <CardContent className="border-t border-slate-100 text-right text-sm">
          <p>Subtotal {money(spo.subtotal)} · Tax {money(spo.tax_total)} · <span className="font-semibold">Total LKR {money(spo.total)}</span></p>
        </CardContent>
      </Card>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Goods receipts</CardTitle></CardHeader>
          <CardContent className="py-2">{spo.goods_receipts.length === 0 ? <p className="py-3 text-center text-xs text-slate-500">Nothing received yet.</p> : (
            <ul className="divide-y divide-slate-100">{spo.goods_receipts.map((g) => <li key={g.id} className="flex justify-between py-2 text-sm"><Link href={`/inventory/receipts/${g.id}`} className="font-medium text-teal-800 hover:underline">{g.number}</Link><span className="text-xs text-slate-500">{date(g.received_date)}{g.supplier_delivery_ref ? ` · ${g.supplier_delivery_ref}` : ""}</span></li>)}</ul>
          )}</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Supplier invoices</CardTitle></CardHeader>
          <CardContent className="py-2">{spo.supplier_invoices.length === 0 ? <p className="py-3 text-center text-xs text-slate-500">No invoices recorded.</p> : (
            <ul className="divide-y divide-slate-100">{spo.supplier_invoices.map((s) => <li key={s.id} className="flex items-center justify-between py-2 text-sm"><Link href={`/purchasing/invoices/${s.id}`} className="font-medium text-teal-800 hover:underline">{s.number} <span className="font-normal text-slate-500">({s.supplier_invoice_number})</span></Link><span className="flex items-center gap-3"><StatusBadge status={s.status} /><span className="tabular">{money(s.total)}</span></span></li>)}</ul>
          )}</CardContent>
        </Card>
      </div>
      <AttachmentsCard type="supplier_purchase_order" id={id} canManage={can("purchasing.manage")} />
    </div>
  );
}
