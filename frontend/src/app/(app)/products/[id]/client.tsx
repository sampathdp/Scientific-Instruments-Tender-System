"use client";

import { useQuery } from "@tanstack/react-query";
import { ImagePlus, Package, Pencil } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { AttachmentsCard } from "@/components/documents/attachments-card";
import { InfoGrid, Stat } from "@/components/data/info-grid";
import { PageHeader } from "@/components/data/page-header";
import { ErrorState, LoadingBlock } from "@/components/data/states";
import { StatusBadge } from "@/components/data/status-badge";
import type { Product } from "@/components/masters/product-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/components/auth/auth-provider";
import { apiGet, errorMessage, http } from "@/lib/api";
import { datetime, money, percent, qty } from "@/lib/format";
import { useInvalidate } from "@/lib/hooks";
import type { One } from "@/lib/types";
import { useRouteParam } from "@/lib/route-param";

interface ProductDetail extends Product {
  current_stock: string | null;
  stock_levels: { id: number; quantity: string; allocated_quantity: string; location: { id: string; name: string; code: string } }[];
  recent_movements: { id: string; type: string; quantity: string; unit_cost: string; balance_after: string; reference: string | null; notes: string | null; moved_at: string; location?: { name: string } }[];
  serials_in_stock: { id: string; serial_number: string; batch_number: string | null }[];
}

function ProductImage({ id, hasImage, canManage, onChange }: { id: string; hasImage: boolean; canManage: boolean; onChange: () => void }) {
  const [src, setSrc] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!hasImage) return;
    let url: string | null = null;
    http.get<Blob>(`/products/${id}/image`, { responseType: "blob", params: { v: Date.now() } }).then((r) => { url = URL.createObjectURL(r.data); setSrc(url); }).catch(() => setSrc(null));
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [id, hasImage]);
  const upload = async (file: File) => {
    if (file.size > 2 * 1024 * 1024) { toast.error("Images must be 2 MB or smaller."); return; }
    setBusy(true);
    try {
      const form = new FormData();
      form.append("image", file);
      await http.post(`/products/${id}/image`, form, { headers: { "Content-Type": "multipart/form-data" } });
      toast.success("Image uploaded.");
      onChange();
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="flex size-40 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {src ? <img src={src} alt="Product" className="size-full object-contain" /> : <Package className="size-10 text-slate-300" />}
      </div>
      {canManage && (
        <>
          <input ref={input} type="file" accept=".jpg,.jpeg,.png,.webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = ""; }} />
          <Button size="sm" variant="outline" onClick={() => input.current?.click()} loading={busy}><ImagePlus /> {hasImage ? "Replace image" : "Upload image"}</Button>
        </>
      )}
    </div>
  );
}

export default function ProductDetailPage() {
  const id = useRouteParam("products");
  const { can } = useAuth();
  const invalidate = useInvalidate();
  const { data: p, error } = useQuery({ queryKey: ["products", id], queryFn: () => apiGet<One<ProductDetail>>(`/products/${id}`).then((r) => r.data) });
  if (error) return <ErrorState error={error} />;
  if (!p) return <LoadingBlock rows={6} />;
  const stock = Number(p.current_stock ?? 0);
  const allocated = p.stock_levels.reduce((s, l) => s + Number(l.allocated_quantity), 0);
  const low = stock - allocated < Number(p.min_stock_level);

  return (
    <div className="space-y-5">
      <PageHeader back="/products" title={p.name} meta={<>{!p.is_active && <Badge>Inactive</Badge>}{p.is_serialized && <Badge tone="violet">Serialised</Badge>}</>}
        description={`${p.sku}${p.category ? ` · ${p.category.name}` : ""}`}
        actions={can("products.manage") && <Button size="sm" variant="outline" asChild><Link href={`/products/${id}/edit`}><Pencil /> Edit</Link></Button>} />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[auto_1fr]">
        <Card><CardContent className="py-4"><ProductImage id={id} hasImage={!!p.image_path} canManage={can("products.manage")} onChange={() => invalidate("products")} /></CardContent></Card>
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="On hand" value={`${qty(stock)} ${p.unit}`} />
            <Stat label="Allocated" value={qty(allocated)} />
            <Stat label="Available" value={qty(stock - allocated)} tone={low ? "danger" : "good"} hint={low ? `Below minimum (${qty(p.min_stock_level)})` : `Minimum ${qty(p.min_stock_level)}`} />
            <Stat label="Stock value (LKR)" value={money(stock * Number(p.average_cost))} hint="At weighted average cost" />
          </div>
          <Card><CardContent>
            <InfoGrid cols={4} items={[
              ["Brand", p.brand], ["Model", p.model], ["Manufacturer", p.manufacturer], ["Unit", p.unit],
              ["Selling price (LKR)", money(p.selling_price)], ["Last purchase price (LKR)", money(p.purchase_price)], ["Weighted avg. cost (LKR)", money(p.average_cost)],
              ["Tax", p.tax_rate ? `${p.tax_rate.name} ${percent(p.tax_rate.rate)}` : null], ["Description", p.description],
            ]} />
          </CardContent></Card>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Stock by location</CardTitle></CardHeader>
          <CardContent className="py-2">
            {p.stock_levels.length === 0 ? <p className="py-3 text-center text-xs text-slate-500">No stock recorded.</p> : (
              <ul className="divide-y divide-slate-100">{p.stock_levels.map((l) => (
                <li key={l.id} className="flex justify-between py-2 text-sm"><span>{l.location.name}</span><span className="tabular">{qty(l.quantity)} on hand · {qty(l.allocated_quantity)} allocated</span></li>
              ))}</ul>
            )}
          </CardContent>
        </Card>
        {p.is_serialized && (
          <Card>
            <CardHeader><CardTitle>Serial numbers in stock ({p.serials_in_stock.length})</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap gap-1.5">
              {p.serials_in_stock.length === 0 ? <p className="text-xs text-slate-500">None in stock.</p> : p.serials_in_stock.map((s) => <span key={s.id} className="rounded border border-slate-200 px-2 py-0.5 text-xs">{s.serial_number}</span>)}
            </CardContent>
          </Card>
        )}
      </div>
      <Card>
        <CardHeader><CardTitle>Recent stock movements</CardTitle><Link href="/inventory" className="text-xs font-medium text-teal-700 hover:underline">Inventory ledger</Link></CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-3 py-2 text-left font-medium">Date</th><th className="px-3 py-2 text-left font-medium">Type</th><th className="px-3 py-2 text-left font-medium">Reference</th><th className="px-3 py-2 text-left font-medium">Location</th><th className="px-3 py-2 text-right font-medium">Qty</th><th className="px-3 py-2 text-right font-medium">Unit cost</th><th className="px-3 py-2 text-right font-medium">Balance</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {p.recent_movements.map((m) => (
                <tr key={m.id}>
                  <td className="px-3 py-2">{datetime(m.moved_at)}</td><td className="px-3 py-2"><StatusBadge status={m.type} /></td>
                  <td className="px-3 py-2">{m.reference ?? m.notes ?? "—"}</td><td className="px-3 py-2">{m.location?.name}</td>
                  <td className={`px-3 py-2 text-right tabular ${Number(m.quantity) < 0 ? "text-red-700" : "text-emerald-700"}`}>{Number(m.quantity) > 0 ? "+" : ""}{qty(m.quantity)}</td>
                  <td className="px-3 py-2 text-right tabular">{money(m.unit_cost)}</td><td className="px-3 py-2 text-right tabular">{qty(m.balance_after)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <AttachmentsCard type="product" id={id} canManage={can("products.manage")} />
    </div>
  );
}
