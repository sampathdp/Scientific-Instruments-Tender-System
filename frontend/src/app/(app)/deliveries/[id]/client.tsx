"use client";

import { useQuery } from "@tanstack/react-query";
import { CalendarCheck, CheckCheck, Receipt, Send, Wrench } from "lucide-react";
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
import { optDate, optText, reqDate, reqText } from "@/components/forms/schemas";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/components/auth/auth-provider";
import { apiGet, apiPost, errorMessage } from "@/lib/api";
import { date, qty, today } from "@/lib/format";
import { useInvalidate } from "@/lib/hooks";
import type { Delivery } from "@/lib/types-logistics";
import { useRouteParam } from "@/lib/route-param";

interface DeliveryResponse { data: Delivery; meta?: { available_serials?: Record<string, string[]> } }

function DispatchDialog({ d, serials, onDone }: { d: Delivery; serials: Record<string, string[]>; onDone: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<Record<string, string[]>>({});
  const [form, setForm] = useState({ dispatched_date: today(), vehicle_no: d.vehicle_no ?? "", driver_name: d.driver_name ?? "" });
  const serialItems = (d.items ?? []).filter((i) => i.product?.is_serialized);

  const toggle = (itemId: string, sn: string, max: number) =>
    setPicked((p) => {
      const cur = p[itemId] ?? [];
      if (cur.includes(sn)) return { ...p, [itemId]: cur.filter((s) => s !== sn) };
      if (cur.length >= max) return p;
      return { ...p, [itemId]: [...cur, sn] };
    });

  const submit = async () => {
    for (const i of serialItems) {
      if ((picked[i.id] ?? []).length !== Number(i.quantity)) {
        toast.error(`Select exactly ${qty(i.quantity)} serial number(s) for ${i.product?.sku}.`);
        return;
      }
    }
    setBusy(true);
    try {
      await apiPost(`/deliveries/${d.id}/dispatch`, { ...form, serials: serialItems.map((i) => ({ delivery_item_id: i.id, serial_numbers: picked[i.id] ?? [] })) });
      await onDone();
      toast.success("Dispatched. Stock has been issued.");
      setOpen(false);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button size="sm" onClick={() => setOpen(true)}><Send /> Dispatch</Button>
      <DialogContent title="Dispatch delivery" description="Issues the goods from stock. Serialised equipment requires the serial numbers being shipped." wide>
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5"><Label htmlFor="dd">Dispatch date</Label><Input id="dd" type="date" value={form.dispatched_date} onChange={(e) => setForm({ ...form, dispatched_date: e.target.value })} /></div>
            <div className="space-y-1.5"><Label htmlFor="vn">Vehicle no.</Label><Input id="vn" value={form.vehicle_no} onChange={(e) => setForm({ ...form, vehicle_no: e.target.value })} /></div>
            <div className="space-y-1.5"><Label htmlFor="dr">Driver</Label><Input id="dr" value={form.driver_name} onChange={(e) => setForm({ ...form, driver_name: e.target.value })} /></div>
          </div>
          {serialItems.map((i) => {
            const options = serials[i.id] ?? [];
            const sel = picked[i.id] ?? [];
            return (
              <div key={i.id} className="rounded-md border border-slate-200 p-3">
                <p className="text-sm font-medium">{i.product?.sku} {i.product?.name} <span className="text-xs font-normal text-slate-500">· select {qty(i.quantity)} ({sel.length} selected)</span></p>
                {options.length < Number(i.quantity) && <p className="mt-1 text-xs text-red-600">Only {options.length} serial number(s) in stock at this location.</p>}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {options.map((sn) => (
                    <button key={sn} type="button" onClick={() => toggle(i.id, sn, Number(i.quantity))}
                      className={`rounded border px-2 py-0.5 text-xs ${sel.includes(sn) ? "border-teal-600 bg-teal-50 text-teal-800" : "border-slate-200 text-slate-600 hover:border-slate-400"}`}>
                      {sn}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={submit} loading={busy}>Dispatch and issue stock</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ConfirmDialog({ d, onDone }: { d: Delivery; onDone: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ delivered_date: today(), recipient_name: d.recipient_name ?? "", recipient_designation: d.recipient_designation ?? "", recipient_phone: d.recipient_phone ?? "", notes: "" });
  const [received, setReceived] = useState<Record<string, string>>(() => Object.fromEntries((d.items ?? []).map((i) => [i.id, String(Number(i.quantity))])));

  const submit = async () => {
    if (!form.recipient_name.trim()) { toast.error("Recipient name is required."); return; }
    setBusy(true);
    try {
      await apiPost(`/deliveries/${d.id}/confirm`, { ...form, items: (d.items ?? []).map((i) => ({ id: i.id, delivered_quantity: received[i.id] })) });
      await onDone();
      toast.success("Delivery confirmed.");
      setOpen(false);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button size="sm" onClick={() => setOpen(true)}><CheckCheck /> Confirm delivery</Button>
      <DialogContent title="Confirm proof of delivery" description="Record what the customer actually received. Any shortfall is returned to stock and stays open on the PO." wide>
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5"><Label htmlFor="cd">Delivered on</Label><Input id="cd" type="date" value={form.delivered_date} onChange={(e) => setForm({ ...form, delivered_date: e.target.value })} /></div>
            <div className="space-y-1.5"><Label htmlFor="cr">Received by <span className="text-red-600">*</span></Label><Input id="cr" value={form.recipient_name} onChange={(e) => setForm({ ...form, recipient_name: e.target.value })} /></div>
            <div className="space-y-1.5"><Label htmlFor="cdes">Designation</Label><Input id="cdes" value={form.recipient_designation} onChange={(e) => setForm({ ...form, recipient_designation: e.target.value })} /></div>
            <div className="space-y-1.5"><Label htmlFor="cp">Phone</Label><Input id="cp" value={form.recipient_phone} onChange={(e) => setForm({ ...form, recipient_phone: e.target.value })} /></div>
          </div>
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-2 py-1.5 text-left">Item</th><th className="px-2 py-1.5 text-right">Dispatched</th><th className="w-32 px-2 py-1.5 text-right">Received</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {(d.items ?? []).map((i) => (
                <tr key={i.id}>
                  <td className="px-2 py-1.5">{i.description}</td>
                  <td className="px-2 py-1.5 text-right tabular">{qty(i.quantity)}</td>
                  <td className="px-2 py-1.5"><Input value={received[i.id] ?? ""} onChange={(e) => setReceived({ ...received, [i.id]: e.target.value })} inputMode="decimal" className="h-8 text-right text-xs" aria-label={`Received quantity for ${i.description}`} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="space-y-1.5"><Label htmlFor="cn">Notes</Label><Textarea id="cn" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={submit} loading={busy}>Confirm delivery</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function DeliveryDetailPage() {
  const id = useRouteParam("deliveries");
  const { can } = useAuth();
  const invalidate = useInvalidate();
  const { data, error } = useQuery({ queryKey: ["deliveries", id], queryFn: () => apiGet<DeliveryResponse>(`/deliveries/${id}`) });
  if (error) return <ErrorState error={error} />;
  if (!data) return <LoadingBlock rows={8} />;
  const d = data.data;
  const a = d.actions;
  const refresh = () => invalidate("deliveries", "purchase-orders", "inventory", "dashboard");
  const pendingInstall = (d.installations ?? []).filter((i) => !i.completed_date);

  return (
    <div className="space-y-5">
      <PageHeader
        back="/deliveries"
        title={d.number}
        meta={<StatusBadge status={d.status} label={d.status_label} />}
        description={<>{d.customer?.name} · PO <Link className="text-teal-700 hover:underline" href={`/purchase-orders/${d.purchase_order_id}`}>{d.purchase_order?.number}</Link></>}
        actions={
          <>
            <PdfButtons url={`/deliveries/${id}/pdf`} filename={`${d.number}.pdf`} label="Delivery note" />
            {a.schedule && (
              <ActionDialog trigger={<Button size="sm" variant="outline"><CalendarCheck /> Schedule</Button>} title="Schedule delivery"
                fields={[{ name: "scheduled_date", label: "Delivery date", type: "date", required: true }]} schema={z.object({ scheduled_date: reqDate("Delivery date") })}
                defaultValues={{ scheduled_date: today() }} submitLabel="Schedule" onSubmit={(v) => apiPost(`/deliveries/${id}/schedule`, v).then(refresh)} successMessage="Delivery scheduled." />
            )}
            {a.dispatch && <DispatchDialog d={d} serials={data.meta?.available_serials ?? {}} onDone={refresh} />}
            {a.confirm && <ConfirmDialog d={d} onDone={refresh} />}
            {a.schedule_installation && (
              <ActionDialog trigger={<Button size="sm" variant="outline"><Wrench /> Schedule installation</Button>} title="Schedule installation"
                fields={[{ name: "scheduled_date", label: "Installation date", type: "date", required: true }, { name: "technician", label: "Technician" }, { name: "notes", label: "Notes", type: "textarea" }]}
                schema={z.object({ scheduled_date: reqDate("Installation date"), technician: optText(255), notes: optText(1000) })}
                submitLabel="Schedule" onSubmit={(v) => apiPost(`/deliveries/${id}/installations`, v).then(refresh)} successMessage="Installation scheduled." />
            )}
            {a.complete_installation && pendingInstall.map((inst) => (
              <ActionDialog key={inst.id} trigger={<Button size="sm"><Wrench /> Complete installation</Button>} title="Complete installation"
                description={`Scheduled ${date(inst.scheduled_date)}${inst.technician ? ` · ${inst.technician}` : ""}`}
                fields={[{ name: "completed_date", label: "Completed on", type: "date" }, { name: "technician", label: "Technician" }, { name: "customer_signoff_name", label: "Customer sign-off by", required: true }, { name: "notes", label: "Notes", type: "textarea" }]}
                schema={z.object({ completed_date: optDate, technician: optText(255), customer_signoff_name: reqText("Customer sign-off name"), notes: optText(1000) })}
                defaultValues={{ completed_date: today(), technician: inst.technician ?? "" }}
                submitLabel="Complete" onSubmit={(v) => apiPost(`/deliveries/${id}/installations/${inst.id}/complete`, v).then(refresh)} successMessage="Installation completed." />
            ))}
            {a.complete && (
              <ActionDialog trigger={<Button size="sm" variant="outline">Close delivery</Button>} title="Mark delivery as completed" submitLabel="Complete"
                onSubmit={() => apiPost(`/deliveries/${id}/complete`).then(refresh)} successMessage="Delivery completed." />
            )}
            {a.invoice && can("invoices.manage") && <Button size="sm" variant="navy" asChild><Link href={`/invoices/new?po=${d.purchase_order_id}&delivery=${id}`}><Receipt /> Invoice this delivery</Link></Button>}
            {a.cancel && (
              <ActionDialog trigger={<Button size="sm" variant="ghost" className="text-red-700">Cancel</Button>} title="Cancel delivery note"
                description="Only deliveries that have not been dispatched can be cancelled. The quantities become available on the PO again." destructive submitLabel="Cancel delivery"
                onSubmit={() => apiPost(`/deliveries/${id}/cancel`).then(refresh)} successMessage="Delivery cancelled." />
            )}
          </>
        }
      />
      <Card>
        <CardContent>
          <InfoGrid cols={4} items={[
            ["Dispatch location", d.location?.name], ["Scheduled", date(d.scheduled_date)], ["Dispatched", date(d.dispatched_date)], ["Delivered", date(d.delivered_date)],
            ["Recipient", d.recipient_name ? `${d.recipient_name}${d.recipient_designation ? `, ${d.recipient_designation}` : ""}` : null], ["Recipient phone", d.recipient_phone],
            ["Vehicle / driver", [d.vehicle_no, d.driver_name].filter(Boolean).join(" · ")], ["Stock issued", d.stock_issued ? "Yes" : "No"],
            ["Delivery address", <span key="a" className="whitespace-pre-line">{d.delivery_address}</span>], ["Installation", d.requires_installation ? "Required" : "Not required"],
            ["Notes", d.notes],
          ]} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Items</CardTitle></CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-3 py-2 text-left font-medium">Item</th><th className="px-3 py-2 text-right font-medium">Dispatched</th><th className="px-3 py-2 text-right font-medium">Received</th><th className="px-3 py-2 text-left font-medium">Batch</th><th className="px-3 py-2 text-left font-medium">Serial numbers</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {(d.items ?? []).map((i) => (
                <tr key={i.id}>
                  <td className="px-3 py-2"><p>{i.description}</p><p className="text-xs text-slate-500">{i.product?.sku ?? i.service?.code}</p></td>
                  <td className="px-3 py-2 text-right tabular">{qty(i.quantity)}</td>
                  <td className="px-3 py-2 text-right tabular">{i.delivered_quantity !== null ? qty(i.delivered_quantity) : "—"}</td>
                  <td className="px-3 py-2">{i.batch_number ?? "—"}</td>
                  <td className="px-3 py-2 text-xs text-slate-600">{(i.serials ?? []).map((s) => s.serial_number).join(", ") || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      {(d.installations ?? []).length > 0 && (
        <Card>
          <CardHeader><CardTitle>Installation</CardTitle></CardHeader>
          <CardContent className="py-2">
            <ul className="divide-y divide-slate-100">{d.installations?.map((inst) => (
              <li key={inst.id} className="py-2 text-sm">
                <p className="font-medium">Scheduled {date(inst.scheduled_date)}{inst.technician ? ` · ${inst.technician}` : ""} <StatusBadge status={inst.completed_date ? "completed" : "scheduled"} /></p>
                {inst.completed_date && <p className="text-xs text-slate-600">Completed {date(inst.completed_date)} · signed off by {inst.customer_signoff_name}</p>}
                {inst.notes && <p className="text-xs text-slate-500">{inst.notes}</p>}
              </li>))}</ul>
          </CardContent>
        </Card>
      )}
      <AttachmentsCard type="delivery" id={id} canManage={can("deliveries.manage")} />
    </div>
  );
}
