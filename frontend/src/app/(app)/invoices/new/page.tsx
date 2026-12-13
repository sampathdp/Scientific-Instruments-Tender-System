"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/data/page-header";
import { RequirePermission } from "@/components/data/require-permission";
import { ErrorState, LoadingBlock } from "@/components/data/states";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiGet, apiPost, errorMessage } from "@/lib/api";
import { date, money, qty, today } from "@/lib/format";
import { useInvalidate } from "@/lib/hooks";
import type { One, PurchaseOrder } from "@/lib/types";
import type { Invoice } from "@/lib/types-logistics";

const INVOICEABLE = ["delivered", "partially_delivered", "installation_pending", "installation_completed", "completed"];

function InvoiceForm({ poId, deliveryId }: { poId: string; deliveryId: string | null }) {
  const router = useRouter();
  const invalidate = useInvalidate();
  const { data: po, error } = useQuery({ queryKey: ["purchase-orders", poId], queryFn: () => apiGet<One<PurchaseOrder>>(`/purchase-orders/${poId}`).then((r) => r.data) });
  const [mode, setMode] = useState<"delivery" | "lines">(deliveryId ? "delivery" : "lines");
  const [delivery, setDelivery] = useState(deliveryId ?? "");
  const [qtys, setQtys] = useState<Record<string, string>>({});
  const [meta, setMeta] = useState({ invoice_date: today(), due_date: "", notes: "" });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (po) setQtys(Object.fromEntries((po.items ?? []).map((i) => [i.id, String(Math.max(0, Number(i.delivered_quantity) - Number(i.invoiced_quantity)))])));
  }, [po]);

  if (error) return <ErrorState error={error} />;
  if (!po) return <LoadingBlock rows={5} />;
  if (!po.actions.create_invoice) return <ErrorState error={new Error(`Invoices cannot be raised for a PO in status ${po.status_label}.`)} />;
  const deliveries = (po.deliveries ?? []).filter((d) => INVOICEABLE.includes(d.status));

  const submit = async () => {
    const body: Record<string, unknown> = { purchase_order_id: po.id, invoice_date: meta.invoice_date, due_date: meta.due_date || null, notes: meta.notes || null };
    if (mode === "delivery") {
      if (!delivery) { toast.error("Choose a delivery to invoice."); return; }
      body.delivery_id = delivery;
    } else {
      const items = (po.items ?? []).filter((i) => Number(qtys[i.id] || 0) > 0).map((i) => ({ purchase_order_item_id: i.id, quantity: qtys[i.id] }));
      if (!items.length) { toast.error("Enter a quantity for at least one line."); return; }
      body.items = items;
    }
    setBusy(true);
    try {
      const r = await apiPost<One<Invoice>>("/invoices", body);
      await invalidate("invoices", "purchase-orders", "deliveries");
      toast.success(`Draft invoice ${r.data.number} created. Review and issue it.`);
      router.push(`/invoices/${r.data.id}`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="grid grid-cols-1 gap-4 py-4 md:grid-cols-4">
          <div><p className="text-xs text-slate-500">Customer</p><p className="text-sm font-medium">{po.customer?.name}</p></div>
          <div><p className="text-xs text-slate-500">Purchase order</p><p className="text-sm font-medium">{po.number} · {po.customer_po_number}</p></div>
          <div><p className="text-xs text-slate-500">PO total (LKR)</p><p className="text-sm font-medium tabular">{money(po.total)}</p></div>
          <div><p className="text-xs text-slate-500">Payment terms</p><p className="text-sm font-medium">{po.payment_terms_days ?? "Default"} days</p></div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>What to invoice</CardTitle>
          <div className="flex gap-1 rounded-md bg-slate-100 p-0.5 text-xs">
            {(["delivery", "lines"] as const).map((m) => (
              <button key={m} type="button" onClick={() => setMode(m)} className={`rounded px-3 py-1 ${mode === m ? "bg-white font-medium shadow-sm" : "text-slate-600"}`}>
                {m === "delivery" ? "A confirmed delivery" : "Selected quantities"}
              </button>
            ))}
          </div>
        </CardHeader>
        {mode === "delivery" ? (
          <CardContent>
            {deliveries.length === 0 ? <p className="text-sm text-slate-500">No confirmed deliveries on this PO yet.</p> : (
              <NativeSelect value={delivery} onChange={(e) => setDelivery(e.target.value)} className="max-w-md" aria-label="Delivery">
                <option value="">Select a delivery…</option>
                {deliveries.map((d) => <option key={d.id} value={d.id}>{d.number} · delivered {date(d.delivered_date)}</option>)}
              </NativeSelect>
            )}
            <p className="mt-2 text-xs text-slate-500">The invoice will contain the quantities received on that delivery that have not been invoiced yet.</p>
          </CardContent>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr><th className="px-3 py-2 text-left font-medium">Item</th><th className="px-3 py-2 text-right font-medium">Ordered</th><th className="px-3 py-2 text-right font-medium">Delivered</th><th className="px-3 py-2 text-right font-medium">Invoiced</th><th className="px-3 py-2 text-right font-medium">Unit price</th><th className="w-32 px-3 py-2 text-right font-medium">Invoice qty</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(po.items ?? []).map((i) => {
                  const max = Number(i.quantity) - Number(i.invoiced_quantity);
                  return (
                    <tr key={i.id}>
                      <td className="px-3 py-2"><p>{i.description}</p><p className="text-xs text-slate-500">{i.item_code}</p></td>
                      <td className="px-3 py-2 text-right tabular">{qty(i.quantity)}</td>
                      <td className="px-3 py-2 text-right tabular">{qty(i.delivered_quantity)}</td>
                      <td className="px-3 py-2 text-right tabular">{qty(i.invoiced_quantity)}</td>
                      <td className="px-3 py-2 text-right tabular">{money(i.unit_price)}</td>
                      <td className="px-3 py-2">
                        <Input value={qtys[i.id] ?? ""} onChange={(e) => setQtys((q) => ({ ...q, [i.id]: e.target.value }))} inputMode="decimal" disabled={max <= 0}
                          className="h-8 text-right text-xs" aria-invalid={Number(qtys[i.id] || 0) > max} aria-label={`Invoice quantity for ${i.description}`} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="px-3 py-2 text-xs text-slate-500">Defaults to delivered but not yet invoiced quantities. Prices, discounts and tax come from the PO and are calculated by the server.</p>
          </div>
        )}
      </Card>
      <Card>
        <CardContent className="grid grid-cols-1 gap-4 py-4 md:grid-cols-3">
          <div className="space-y-1.5"><Label htmlFor="idate">Invoice date</Label><Input id="idate" type="date" value={meta.invoice_date} onChange={(e) => setMeta({ ...meta, invoice_date: e.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="due">Due date</Label><Input id="due" type="date" value={meta.due_date} onChange={(e) => setMeta({ ...meta, due_date: e.target.value })} /><p className="text-xs text-slate-500">Leave blank to apply the payment terms.</p></div>
          <div className="space-y-1.5"><Label htmlFor="inotes">Notes</Label><Textarea id="inotes" rows={2} value={meta.notes} onChange={(e) => setMeta({ ...meta, notes: e.target.value })} /></div>
        </CardContent>
      </Card>
      <div className="flex justify-end gap-2">
        <Button variant="outline" asChild><Link href={`/purchase-orders/${po.id}`}>Cancel</Link></Button>
        <Button onClick={submit} loading={busy}>Create draft invoice</Button>
      </div>
    </div>
  );
}

function PoPicker() {
  const router = useRouter();
  const { data } = useQuery({
    queryKey: ["purchase-orders", "invoiceable"],
    queryFn: () => apiGet<{ data: PurchaseOrder[] }>("/purchase-orders", { status: "confirmed,processing,partially_delivered,fully_delivered", per_page: 100 }).then((r) => r.data),
  });
  return (
    <Card><CardContent className="space-y-3 py-6">
      <p className="text-sm text-slate-600">Choose the customer purchase order to invoice.</p>
      <ul className="max-w-xl divide-y divide-slate-100 rounded-md border border-slate-200">
        {(data ?? []).map((p) => (
          <li key={p.id}><button type="button" onClick={() => router.replace(`/invoices/new?po=${p.id}`)} className="flex w-full justify-between px-3 py-2 text-left text-sm hover:bg-slate-50">
            <span><span className="font-medium">{p.number}</span> · {p.customer?.name}</span><span className="text-xs text-slate-500">{p.status_label}</span>
          </button></li>
        ))}
      </ul>
    </CardContent></Card>
  );
}

function NewInvoice() {
  const p = useSearchParams();
  const po = p.get("po");
  return po ? <InvoiceForm poId={po} deliveryId={p.get("delivery")} /> : <PoPicker />;
}

export default function NewInvoicePage() {
  return (
    <RequirePermission permission="invoices.manage">
      <PageHeader title="New invoice" back="/invoices" description="Invoices are created as drafts and become immutable once issued." />
      <Suspense><NewInvoice /></Suspense>
    </RequirePermission>
  );
}
