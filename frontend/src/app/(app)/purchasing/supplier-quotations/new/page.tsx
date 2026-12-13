"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/data/page-header";
import { RequirePermission } from "@/components/data/require-permission";
import { LookupSelect } from "@/components/forms/lookup-select";
import { PurchaseLinesEditor, newPurchaseLine, validateLines, type PurchaseLine } from "@/components/purchasing/purchase-lines";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiGet, apiPost, errorMessage } from "@/lib/api";
import { today } from "@/lib/format";
import { useInvalidate } from "@/lib/hooks";
import type { One } from "@/lib/types";

interface PRItems { id: string; number: string; items: { quantity: string; product: { id: string; sku: string; name: string } }[] }

function SQForm() {
  const p = useSearchParams();
  const router = useRouter();
  const invalidate = useInvalidate();
  const prId = p.get("pr");
  const { data: pr } = useQuery({ queryKey: ["purchasing", "pr", prId], queryFn: () => apiGet<One<PRItems>>(`/purchasing/purchase-requests/${prId}`).then((r) => r.data), enabled: !!prId });
  const [supplier, setSupplier] = useState("");
  const [lines, setLines] = useState<PurchaseLine[]>([newPurchaseLine()]);
  const [meta, setMeta] = useState({ supplier_reference: "", quotation_date: today(), valid_until: "", lead_time_days: "", notes: "" });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (pr) setLines(pr.items.map((i) => newPurchaseLine({ product_id: i.product.id, label: `${i.product.sku} ${i.product.name}`, quantity: String(Number(i.quantity)) })));
  }, [pr]);

  const submit = async () => {
    if (!supplier) { toast.error("Select the supplier."); return; }
    const err = validateLines(lines, true);
    if (err) { toast.error(err); return; }
    setBusy(true);
    try {
      const r = await apiPost<One<{ id: string; number: string }>>("/purchasing/supplier-quotations", {
        supplier_id: supplier, purchase_request_id: prId, ...meta, valid_until: meta.valid_until || null, lead_time_days: meta.lead_time_days || null, notes: meta.notes || null,
        items: lines.map((l) => ({ product_id: l.product_id, quantity: l.quantity, unit_price: l.price, tax_rate: l.tax_rate })),
      });
      await invalidate("purchasing");
      toast.success(`Supplier quotation ${r.data.number} recorded.`);
      router.push(prId ? `/purchasing/requests/${prId}` : `/purchasing/supplier-quotations/${r.data.id}`);
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader><CardTitle>Supplier and validity</CardTitle>{pr && <span className="text-xs text-slate-500">For {pr.number}</span>}</CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="space-y-1.5"><Label>Supplier <span className="text-red-600">*</span></Label><LookupSelect type="suppliers" value={supplier || null} onChange={(v) => setSupplier(v ?? "")} /></div>
          <div className="space-y-1.5"><Label htmlFor="sr">Supplier reference</Label><Input id="sr" value={meta.supplier_reference} onChange={(e) => setMeta({ ...meta, supplier_reference: e.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="qd">Quotation date</Label><Input id="qd" type="date" value={meta.quotation_date} onChange={(e) => setMeta({ ...meta, quotation_date: e.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="vu">Valid until</Label><Input id="vu" type="date" value={meta.valid_until} onChange={(e) => setMeta({ ...meta, valid_until: e.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="lt">Lead time (days)</Label><Input id="lt" inputMode="numeric" value={meta.lead_time_days} onChange={(e) => setMeta({ ...meta, lead_time_days: e.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="nt">Notes</Label><Textarea id="nt" rows={2} value={meta.notes} onChange={(e) => setMeta({ ...meta, notes: e.target.value })} /></div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Quoted prices</CardTitle></CardHeader>
        <CardContent><PurchaseLinesEditor lines={lines} onChange={setLines} priceLabel="Unit price" /></CardContent>
      </Card>
      <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => router.back()}>Cancel</Button><Button onClick={submit} loading={busy}>Record quotation</Button></div>
    </div>
  );
}

export default function NewSupplierQuotationPage() {
  return (
    <RequirePermission permission="purchasing.manage">
      <PageHeader title="Record supplier quotation" back="/purchasing" />
      <Suspense><SQForm /></Suspense>
    </RequirePermission>
  );
}
