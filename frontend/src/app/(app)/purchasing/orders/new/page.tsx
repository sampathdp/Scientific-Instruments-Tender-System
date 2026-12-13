"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/data/page-header";
import { RequirePermission } from "@/components/data/require-permission";
import { LookupSelect } from "@/components/forms/lookup-select";
import { PurchaseLinesEditor, newPurchaseLine, validateLines } from "@/components/purchasing/purchase-lines";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiGet, apiPost, errorMessage } from "@/lib/api";
import { money, today } from "@/lib/format";
import { useInvalidate } from "@/lib/hooks";
import type { One } from "@/lib/types";

interface SQ { id: string; number: string; total: string; purchase_request?: { id: string; number: string } | null; supplier: { id: string; name: string }; items: { id: string; quantity: string; unit_price: string; product: { sku: string; name: string } }[] }

function SpoForm() {
  const p = useSearchParams();
  const router = useRouter();
  const invalidate = useInvalidate();
  const sqId = p.get("sq");
  const { data: sq } = useQuery({ queryKey: ["purchasing", "sq", sqId], queryFn: () => apiGet<One<SQ>>(`/purchasing/supplier-quotations/${sqId}`).then((r) => r.data), enabled: !!sqId });
  const [supplier, setSupplier] = useState("");
  const [location, setLocation] = useState("");
  const [lines, setLines] = useState([newPurchaseLine()]);
  const [meta, setMeta] = useState({ order_date: today(), expected_date: "", notes: "" });
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const body: Record<string, unknown> = { order_date: meta.order_date, expected_date: meta.expected_date || null, notes: meta.notes || null, location_id: location || null };
    if (sqId && !sq) return; // source quotation still loading
    if (sq) {
      Object.assign(body, { supplier_id: sq.supplier.id, supplier_quotation_id: sq.id, purchase_request_id: sq.purchase_request?.id ?? null });
    } else {
      if (!supplier) { toast.error("Select the supplier."); return; }
      const err = validateLines(lines, true);
      if (err) { toast.error(err); return; }
      Object.assign(body, { supplier_id: supplier, items: lines.map((l) => ({ product_id: l.product_id, quantity: l.quantity, unit_cost: l.price, tax_rate: l.tax_rate })) });
    }
    setBusy(true);
    try {
      const r = await apiPost<One<{ id: string; number: string }>>("/purchasing/supplier-purchase-orders", body);
      await invalidate("purchasing");
      toast.success(`Supplier PO ${r.data.number} created as draft.`);
      router.push(`/purchasing/orders/${r.data.id}`);
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader><CardTitle>Order</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {sq ? (
            <div className="md:col-span-3 rounded-md bg-teal-50 px-3 py-2 text-sm text-teal-900">From supplier quotation <strong>{sq.number}</strong> · {sq.supplier.name} · LKR {money(sq.total)}. Lines and prices are copied from the quotation.</div>
          ) : (
            <div className="space-y-1.5"><Label>Supplier <span className="text-red-600">*</span></Label><LookupSelect type="suppliers" value={supplier || null} onChange={(v) => setSupplier(v ?? "")} /></div>
          )}
          <div className="space-y-1.5"><Label>Receive into</Label><LookupSelect type="locations" value={location || null} onChange={(v) => setLocation(v ?? "")} allowClear placeholder="Default warehouse" /></div>
          <div className="space-y-1.5"><Label htmlFor="od">Order date</Label><Input id="od" type="date" value={meta.order_date} onChange={(e) => setMeta({ ...meta, order_date: e.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="ed">Expected delivery</Label><Input id="ed" type="date" value={meta.expected_date} onChange={(e) => setMeta({ ...meta, expected_date: e.target.value })} /></div>
          <div className="space-y-1.5 md:col-span-2"><Label htmlFor="sn">Notes</Label><Textarea id="sn" rows={2} value={meta.notes} onChange={(e) => setMeta({ ...meta, notes: e.target.value })} /></div>
        </CardContent>
      </Card>
      {!sqId && (
        <Card>
          <CardHeader><CardTitle>Items</CardTitle></CardHeader>
          <CardContent><PurchaseLinesEditor lines={lines} onChange={setLines} /></CardContent>
        </Card>
      )}
      {sq && (
        <Card>
          <CardHeader><CardTitle>Items from quotation</CardTitle></CardHeader>
          <CardContent className="py-2"><ul className="divide-y divide-slate-100">{sq.items.map((i) => <li key={i.id} className="flex justify-between py-2 text-sm"><span>{i.product.sku} {i.product.name}</span><span className="tabular">{Number(i.quantity)} × {money(i.unit_price)}</span></li>)}</ul></CardContent>
        </Card>
      )}
      <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => router.back()}>Cancel</Button><Button onClick={submit} loading={busy} disabled={!!sqId && !sq}>Create draft supplier PO</Button></div>
    </div>
  );
}

export default function NewSupplierPoPage() {
  return (
    <RequirePermission permission="purchasing.manage">
      <PageHeader title="New supplier purchase order" back="/purchasing" />
      <Suspense><SpoForm /></Suspense>
    </RequirePermission>
  );
}
