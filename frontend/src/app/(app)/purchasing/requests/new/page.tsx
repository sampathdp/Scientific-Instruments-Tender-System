"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/data/page-header";
import { RequirePermission } from "@/components/data/require-permission";
import { PurchaseLinesEditor, newPurchaseLine, validateLines } from "@/components/purchasing/purchase-lines";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiPost, errorMessage } from "@/lib/api";
import { today } from "@/lib/format";
import { useInvalidate } from "@/lib/hooks";
import type { One } from "@/lib/types";

function RequestForm() {
  const p = useSearchParams();
  const router = useRouter();
  const invalidate = useInvalidate();
  const [lines, setLines] = useState([newPurchaseLine()]);
  const [meta, setMeta] = useState({ request_date: today(), required_date: "", notes: "" });
  const [busy, setBusy] = useState(false);
  const po = p.get("po");

  const submit = async () => {
    const err = validateLines(lines, false);
    if (err) { toast.error(err); return; }
    setBusy(true);
    try {
      const r = await apiPost<One<{ id: string; number: string }>>("/purchasing/purchase-requests", {
        purchase_order_id: po, request_date: meta.request_date, required_date: meta.required_date || null, notes: meta.notes || null,
        items: lines.map((l) => ({ product_id: l.product_id, quantity: l.quantity })),
      });
      await invalidate("purchasing");
      toast.success(`Purchase request ${r.data.number} created.`);
      router.push(`/purchasing/requests/${r.data.id}`);
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-5">
      {po && <div className="rounded-md border border-teal-200 bg-teal-50 px-4 py-2 text-sm text-teal-900">Back-to-back request for {p.get("po_number") ?? "the selected customer PO"}.</div>}
      <Card>
        <CardHeader><CardTitle>Items required</CardTitle></CardHeader>
        <CardContent><PurchaseLinesEditor lines={lines} onChange={setLines} withPrice={false} /></CardContent>
      </Card>
      <Card>
        <CardContent className="grid grid-cols-1 gap-4 py-4 md:grid-cols-3">
          <div className="space-y-1.5"><Label htmlFor="rd">Request date</Label><Input id="rd" type="date" value={meta.request_date} onChange={(e) => setMeta({ ...meta, request_date: e.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="qd">Required by</Label><Input id="qd" type="date" value={meta.required_date} onChange={(e) => setMeta({ ...meta, required_date: e.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="rn">Notes</Label><Textarea id="rn" rows={2} value={meta.notes} onChange={(e) => setMeta({ ...meta, notes: e.target.value })} /></div>
        </CardContent>
      </Card>
      <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => router.back()}>Cancel</Button><Button onClick={submit} loading={busy}>Create request</Button></div>
    </div>
  );
}

export default function NewPurchaseRequestPage() {
  return (
    <RequirePermission permission="purchasing.manage">
      <PageHeader title="New purchase request" back="/purchasing" description="Request supplier quotations for the products needed." />
      <Suspense><RequestForm /></Suspense>
    </RequirePermission>
  );
}
