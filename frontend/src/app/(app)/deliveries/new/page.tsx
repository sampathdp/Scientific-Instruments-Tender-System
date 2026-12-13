"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/data/page-header";
import { RequirePermission } from "@/components/data/require-permission";
import { ErrorState, LoadingBlock } from "@/components/data/states";
import { LookupSelect } from "@/components/forms/lookup-select";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiErrorBody, apiGet, apiPost, errorMessage } from "@/lib/api";
import { qty } from "@/lib/format";
import { useInvalidate, useLookup } from "@/lib/hooks";
import type { One, PurchaseOrder } from "@/lib/types";
import type { Delivery } from "@/lib/types-logistics";

function DeliveryForm({ poId }: { poId: string }) {
  const router = useRouter();
  const invalidate = useInvalidate();
  const { data: po, error } = useQuery({ queryKey: ["purchase-orders", poId], queryFn: () => apiGet<One<PurchaseOrder>>(`/purchase-orders/${poId}`).then((r) => r.data) });
  const { data: locationData } = useLookup("locations");
  const locations = useMemo(() => locationData ?? [], [locationData]);
  const [qtys, setQtys] = useState<Record<string, string>>({});
  const [batches, setBatches] = useState<Record<string, string>>({});
  const [form, setForm] = useState({ location_id: "", scheduled_date: "", delivery_address: "", recipient_name: "", recipient_phone: "", vehicle_no: "", driver_name: "", notes: "", requires_installation: false });
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string[]>>({});

  useEffect(() => {
    if (!po) return;
    setQtys(Object.fromEntries((po.items ?? []).map((i) => [i.id, String(Number(i.remaining_to_deliver ?? 0))])));
    setForm((f) => ({ ...f, delivery_address: po.delivery_address ?? "" }));
  }, [po]);
  useEffect(() => {
    const def = locations.find((l) => (l.meta as { is_default?: boolean } | undefined)?.is_default);
    if (def) setForm((f) => (f.location_id ? f : { ...f, location_id: String(def.value) }));
  }, [locations]);

  if (error) return <ErrorState error={error} />;
  if (!po) return <LoadingBlock rows={5} />;
  if (!po.actions.create_delivery) return <ErrorState error={new Error(`Deliveries cannot be created for a PO in status ${po.status_label}. Confirm the PO first.`)} />;

  const submit = async () => {
    const items = (po.items ?? [])
      .filter((i) => Number(qtys[i.id] || 0) > 0)
      .map((i) => ({ purchase_order_item_id: i.id, quantity: qtys[i.id], batch_number: batches[i.id] || null }));
    if (!items.length) { toast.error("Enter a quantity for at least one line."); return; }
    setBusy(true);
    setErrors({});
    try {
      const r = await apiPost<One<Delivery>>("/deliveries", { purchase_order_id: po.id, ...form, location_id: form.location_id || null, scheduled_date: form.scheduled_date || null, items });
      await invalidate("deliveries", "purchase-orders");
      toast.success(`Delivery note ${r.data.number} created.`);
      router.push(`/deliveries/${r.data.id}`);
    } catch (e) {
      setErrors(apiErrorBody(e).errors ?? {});
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const set = (k: keyof typeof form, v: string | boolean) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader><CardTitle>Items to deliver</CardTitle><span className="text-xs text-slate-500">Quantities cannot exceed the remaining quantity per line.</span></CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr><th className="px-3 py-2 text-left font-medium">Item</th><th className="px-3 py-2 text-right font-medium">Ordered</th><th className="px-3 py-2 text-right font-medium">Delivered</th><th className="px-3 py-2 text-right font-medium">Remaining</th><th className="w-32 px-3 py-2 text-right font-medium">This delivery</th><th className="w-40 px-3 py-2 text-left font-medium">Batch no.</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(po.items ?? []).map((i, idx) => {
                const remaining = Number(i.remaining_to_deliver ?? 0);
                const over = Number(qtys[i.id] || 0) > remaining;
                const err = errors[`items.${idx}.quantity`]?.[0];
                return (
                  <tr key={i.id}>
                    <td className="px-3 py-2"><p>{i.description}</p><p className="text-xs text-slate-500">{i.item_code}</p></td>
                    <td className="px-3 py-2 text-right tabular">{qty(i.quantity)}</td>
                    <td className="px-3 py-2 text-right tabular">{qty(i.delivered_quantity)}</td>
                    <td className="px-3 py-2 text-right tabular">{qty(remaining)}</td>
                    <td className="px-3 py-2">
                      <Input value={qtys[i.id] ?? ""} onChange={(e) => setQtys((q) => ({ ...q, [i.id]: e.target.value }))} inputMode="decimal" disabled={remaining <= 0}
                        className="h-8 text-right text-xs" aria-invalid={over || !!err} aria-label={`Quantity for ${i.description}`} />
                      {(over || err) && <p className="mt-1 text-xs text-red-600">{err ?? `Max ${qty(remaining)}`}</p>}
                    </td>
                    <td className="px-3 py-2">
                      {i.item_type === "product" && <Input value={batches[i.id] ?? ""} onChange={(e) => setBatches((b) => ({ ...b, [i.id]: e.target.value }))} className="h-8 text-xs" aria-label="Batch number" />}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
      <Card>
        <CardHeader><CardTitle>Delivery details</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1.5"><Label>Dispatch from</Label>
            <LookupSelect type="locations" value={form.location_id || null} onChange={(v) => set("location_id", v ?? "")} selectedLabel={String(locations.find((l) => String(l.value) === form.location_id)?.label ?? "")} />
          </div>
          <div className="space-y-1.5"><Label htmlFor="sd">Scheduled date</Label><Input id="sd" type="date" value={form.scheduled_date} onChange={(e) => set("scheduled_date", e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="rn">Recipient name</Label><Input id="rn" value={form.recipient_name} onChange={(e) => set("recipient_name", e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="rp">Recipient phone</Label><Input id="rp" value={form.recipient_phone} onChange={(e) => set("recipient_phone", e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="vn">Vehicle no.</Label><Input id="vn" value={form.vehicle_no} onChange={(e) => set("vehicle_no", e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="dn">Driver</Label><Input id="dn" value={form.driver_name} onChange={(e) => set("driver_name", e.target.value)} /></div>
          <div className="space-y-1.5 md:col-span-2"><Label htmlFor="da">Delivery address</Label><Textarea id="da" rows={3} value={form.delivery_address} onChange={(e) => set("delivery_address", e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="nt">Notes</Label><Textarea id="nt" rows={3} value={form.notes} onChange={(e) => set("notes", e.target.value)} /></div>
          <label className="flex items-center gap-2 text-sm text-slate-700"><Checkbox checked={form.requires_installation} onCheckedChange={(c) => set("requires_installation", c === true)} /> Installation and commissioning required</label>
        </CardContent>
      </Card>
      <div className="flex justify-end gap-2">
        <Button variant="outline" asChild><Link href={`/purchase-orders/${po.id}`}>Cancel</Link></Button>
        <Button onClick={submit} loading={busy}>Create delivery note</Button>
      </div>
    </div>
  );
}

function NewDelivery() {
  const p = useSearchParams();
  const router = useRouter();
  const po = p.get("po");
  if (!po) {
    return (
      <Card><CardContent className="space-y-3 py-6">
        <p className="text-sm text-slate-600">Choose the customer purchase order to deliver against.</p>
        <div className="max-w-md"><PoPicker onPick={(id) => router.replace(`/deliveries/new?po=${id}`)} /></div>
      </CardContent></Card>
    );
  }
  return <DeliveryForm poId={po} />;
}

function PoPicker({ onPick }: { onPick: (id: string) => void }) {
  const { data } = useQuery({
    queryKey: ["purchase-orders", "deliverable"],
    queryFn: () => apiGet<{ data: PurchaseOrder[] }>("/purchase-orders", { status: "confirmed,processing,partially_delivered", per_page: 100 }).then((r) => r.data),
  });
  return (
    <ul className="divide-y divide-slate-100 rounded-md border border-slate-200">
      {(data ?? []).map((p) => (
        <li key={p.id}><button type="button" onClick={() => onPick(p.id)} className="flex w-full justify-between px-3 py-2 text-left text-sm hover:bg-slate-50">
          <span><span className="font-medium">{p.number}</span> · {p.customer?.name}</span><span className="text-xs text-slate-500">{p.status_label}</span>
        </button></li>
      ))}
      {data?.length === 0 && <li className="px-3 py-4 text-center text-xs text-slate-500">No purchase orders awaiting delivery.</li>}
    </ul>
  );
}

export default function NewDeliveryPage() {
  return (
    <RequirePermission permission="deliveries.manage">
      <PageHeader title="New delivery note" back="/deliveries" />
      <Suspense><NewDelivery /></Suspense>
    </RequirePermission>
  );
}
