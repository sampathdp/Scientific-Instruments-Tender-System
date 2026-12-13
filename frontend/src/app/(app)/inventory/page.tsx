"use client";

import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { z } from "zod";
import { DataTable, type Column } from "@/components/data/data-table";
import { Stat } from "@/components/data/info-grid";
import { PageHeader } from "@/components/data/page-header";
import { StatusBadge } from "@/components/data/status-badge";
import { ActionDialog } from "@/components/forms/action-dialog";
import { reqId, reqText } from "@/components/forms/schemas";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/components/auth/auth-provider";
import { apiGet, apiPost } from "@/lib/api";
import { date, datetime, money, moneyCompact, qty } from "@/lib/format";
import { useInvalidate } from "@/lib/hooks";
import { cn, humanize } from "@/lib/utils";

interface Summary { stock_value: number; units: number; allocated: number; low_stock: number; serials_in_stock: number; locations: { id: string; code: string; name: string; is_default: boolean; units: string | null }[] }
interface StockRow { id: string; sku: string; name: string; unit: string; current_stock: string | null; allocated_stock: string | null; available: number; stock_value: number; min_stock_level: string; is_low: boolean; is_serialized: boolean; category?: { name: string } | null }
interface Movement { id: string; type: string; quantity: string; unit_cost: string; balance_after: string; reference: string | null; batch_number: string | null; notes: string | null; moved_at: string; product: { id: string; sku: string; name: string }; location: { name: string }; creator?: { name: string } | null }
interface Serial { id: string; serial_number: string; batch_number: string | null; status: string; warranty_expiry: string | null; product: { id: string; sku: string; name: string }; location?: { name: string } | null; customer?: { id: string; name: string } | null; purchase_order?: { id: string; number: string } | null }
interface Grn { id: string; number: string; received_date: string; supplier_delivery_ref: string | null; items_count: number; supplier: { name: string }; supplier_purchase_order?: { id: string; number: string } | null; location?: { name: string } | null; receiver?: { name: string } | null }
interface Alloc { id: string; quantity: string; fulfilled_quantity: string; status: string; created_at: string; product: { sku: string; name: string }; location: { name: string }; customer: { name: string }; purchase_order: { id: string; number: string } }

const stockCols: Column<StockRow>[] = [
  { key: "sku", header: "SKU", sortKey: "sku", cell: (r) => <span className="font-medium">{r.sku}</span> },
  { key: "name", header: "Product", sortKey: "name", cell: (r) => <div><p>{r.name}</p><p className="text-xs text-slate-500">{r.category?.name}{r.is_serialized ? " · serialised" : ""}</p></div> },
  { key: "on_hand", header: "On hand", align: "right", cell: (r) => `${qty(r.current_stock ?? 0)} ${r.unit}` },
  { key: "allocated", header: "Allocated", align: "right", cell: (r) => qty(r.allocated_stock ?? 0) },
  { key: "available", header: "Available", align: "right", cell: (r) => <span className={cn("font-medium", r.is_low && "text-amber-700")}>{qty(r.available)}</span> },
  { key: "min", header: "Reorder level", align: "right", cell: (r) => (Number(r.min_stock_level) > 0 ? qty(r.min_stock_level) : "—") },
  { key: "flag", header: "", cell: (r) => r.is_low && <Badge tone="amber"><AlertTriangle className="size-3" /> Low stock</Badge> },
  { key: "value", header: "Value (LKR)", align: "right", cell: (r) => money(r.stock_value) },
];
const MOVE_TYPES = ["receipt", "issue", "return", "adjustment_in", "adjustment_out"];
const moveCols: Column<Movement>[] = [
  { key: "moved_at", header: "When", sortKey: "moved_at", cell: (r) => datetime(r.moved_at) },
  { key: "product", header: "Product", cell: (r) => <Link href={`/products/${r.product.id}`} className="hover:underline" onClick={(e) => e.stopPropagation()}>{r.product.sku} {r.product.name}</Link> },
  { key: "type", header: "Type", cell: (r) => <StatusBadge status={r.type} /> },
  { key: "qty", header: "Qty", align: "right", cell: (r) => <span className={Number(r.quantity) < 0 ? "text-red-700" : "text-emerald-700"}>{Number(r.quantity) > 0 ? "+" : ""}{qty(r.quantity)}</span> },
  { key: "balance", header: "Balance", align: "right", cell: (r) => qty(r.balance_after) },
  { key: "cost", header: "Unit cost", align: "right", cell: (r) => money(r.unit_cost) },
  { key: "location", header: "Location", cell: (r) => r.location.name },
  { key: "ref", header: "Reference", cell: (r) => <div><p>{r.reference ?? "—"}</p>{r.notes && <p className="max-w-56 truncate text-xs text-slate-500" title={r.notes}>{r.notes}</p>}</div> },
  { key: "by", header: "By", cell: (r) => r.creator?.name ?? "System" },
];
const serialCols: Column<Serial>[] = [
  { key: "serial", header: "Serial number", sortKey: "serial_number", cell: (r) => <span className="font-mono text-xs">{r.serial_number}</span> },
  { key: "product", header: "Product", cell: (r) => `${r.product.sku} ${r.product.name}` },
  { key: "status", header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
  { key: "location", header: "Location", cell: (r) => r.location?.name ?? "—" },
  { key: "customer", header: "Customer", cell: (r) => r.customer?.name ?? "—" },
  { key: "po", header: "Customer PO", cell: (r) => (r.purchase_order ? <Link href={`/purchase-orders/${r.purchase_order.id}`} className="text-teal-800 hover:underline" onClick={(e) => e.stopPropagation()}>{r.purchase_order.number}</Link> : "—") },
  { key: "warranty", header: "Warranty until", cell: (r) => date(r.warranty_expiry) },
];
const grnCols: Column<Grn>[] = [
  { key: "number", header: "GRN", sortKey: "number", cell: (r) => <span className="font-medium text-teal-800">{r.number}</span> },
  { key: "date", header: "Received", sortKey: "received_date", cell: (r) => date(r.received_date) },
  { key: "supplier", header: "Supplier", cell: (r) => r.supplier.name },
  { key: "spo", header: "Supplier PO", cell: (r) => r.supplier_purchase_order?.number ?? "—" },
  { key: "ref", header: "Delivery ref.", cell: (r) => r.supplier_delivery_ref ?? "—" },
  { key: "location", header: "Location", cell: (r) => r.location?.name },
  { key: "lines", header: "Lines", align: "right", cell: (r) => r.items_count },
  { key: "by", header: "Received by", cell: (r) => r.receiver?.name },
];
const allocCols: Column<Alloc>[] = [
  { key: "created", header: "Allocated", sortKey: "created_at", cell: (r) => datetime(r.created_at) },
  { key: "product", header: "Product", cell: (r) => `${r.product.sku} ${r.product.name}` },
  { key: "customer", header: "Customer", cell: (r) => r.customer.name },
  { key: "po", header: "Customer PO", cell: (r) => <Link href={`/purchase-orders/${r.purchase_order.id}`} className="text-teal-800 hover:underline">{r.purchase_order.number}</Link> },
  { key: "location", header: "Location", cell: (r) => r.location.name },
  { key: "qty", header: "Qty", align: "right", cell: (r) => qty(r.quantity) },
  { key: "fulfilled", header: "Delivered", align: "right", cell: (r) => qty(r.fulfilled_quantity) },
  { key: "status", header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
];

export default function InventoryPage() {
  const { can } = useAuth();
  const invalidate = useInvalidate();
  const { data: s } = useQuery({ queryKey: ["inventory", "summary"], queryFn: () => apiGet<{ data: Summary }>("/inventory/summary").then((r) => r.data) });

  return (
    <div>
      <PageHeader title="Inventory" description="Stock on hand by product, movements ledger, serial numbers, goods receipts and customer allocations."
        actions={can("inventory.manage") && (
          <ActionDialog
            trigger={<Button variant="outline"><SlidersHorizontal /> Stock adjustment</Button>}
            title="Manual stock adjustment"
            description="Use a positive quantity to add stock and a negative quantity to remove it. Stock can never go below zero; serialised items are received through goods receipts."
            fields={[
              { name: "product_id", label: "Product", type: "lookup", lookup: "products", required: true, span: 2 },
              { name: "location_id", label: "Location", type: "lookup", lookup: "locations", required: true },
              { name: "quantity", label: "Quantity (+/−)", type: "number", required: true, step: "0.01" },
              { name: "reason", label: "Reason", type: "textarea", required: true, span: 2 },
            ]}
            schema={z.object({
              product_id: reqId("Product"), location_id: reqId("Location"),
              quantity: z.union([z.string(), z.number()]).refine((v) => v !== "" && !Number.isNaN(Number(v)) && Number(v) !== 0, "Enter a non-zero quantity."),
              reason: reqText("Reason", 500),
            })}
            submitLabel="Post adjustment"
            onSubmit={(v) => apiPost("/inventory/adjustments", v).then(() => invalidate("inventory", "products", "dashboard"))}
            successMessage="Stock adjusted."
          />
        )} />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Stock value (cost)" value={s ? `LKR ${moneyCompact(s.stock_value)}` : "…"} hint="Weighted average cost" />
        <Stat label="Units on hand" value={s ? qty(s.units) : "…"} />
        <Stat label="Allocated to orders" value={s ? qty(s.allocated) : "…"} />
        <Stat label="Low-stock products" value={s ? String(s.low_stock) : "…"} tone={s && s.low_stock > 0 ? "warn" : "default"} />
        <Stat label="Serialised units in stock" value={s ? String(s.serials_in_stock) : "…"} />
      </div>
      <Tabs defaultValue="stock">
        <TabsList>
          <TabsTrigger value="stock">Stock</TabsTrigger>
          <TabsTrigger value="movements">Movements</TabsTrigger>
          <TabsTrigger value="serials">Serial numbers</TabsTrigger>
          <TabsTrigger value="receipts">Goods receipts</TabsTrigger>
          <TabsTrigger value="allocations">Allocations</TabsTrigger>
        </TabsList>
        <TabsContent value="stock">
          <DataTable<StockRow> endpoint="/inventory/stock" queryKey="inventory" columns={stockCols} searchPlaceholder="SKU or product name…" rowHref={(r) => `/products/${r.id}`}
            filters={[
              { key: "low_stock", label: "Stock level", kind: "options", options: [{ value: "1", label: "Low stock only" }] },
              { key: "category_id", label: "Category", kind: "lookup", lookup: "categories" },
              { key: "location_id", label: "Location", kind: "lookup", lookup: "locations" },
            ]} />
        </TabsContent>
        <TabsContent value="movements">
          <DataTable<Movement> endpoint="/inventory/movements" queryKey="inventory" columns={moveCols} searchPlaceholder="Reference, SKU or product…" defaultSort={{ key: "moved_at", dir: "desc" }}
            filters={[
              { key: "type", label: "Type", kind: "options", options: MOVE_TYPES.map((t) => ({ value: t, label: humanize(t) })) },
              { key: "product_id", label: "Product", kind: "lookup", lookup: "products" },
              { key: "location_id", label: "Location", kind: "lookup", lookup: "locations" },
              { key: "date_from", label: "From", kind: "date" }, { key: "date_to", label: "To", kind: "date" },
            ]} />
        </TabsContent>
        <TabsContent value="serials">
          <DataTable<Serial> endpoint="/inventory/serials" queryKey="inventory" columns={serialCols} searchPlaceholder="Serial, batch, SKU…"
            filters={[
              { key: "status", label: "Status", kind: "options", options: ["in_stock", "allocated", "delivered", "returned"].map((t) => ({ value: t, label: humanize(t) })) },
              { key: "product_id", label: "Product", kind: "lookup", lookup: "products" },
              { key: "customer_id", label: "Customer", kind: "lookup", lookup: "customers" },
            ]} />
        </TabsContent>
        <TabsContent value="receipts">
          <DataTable<Grn> endpoint="/inventory/goods-receipts" queryKey="inventory" columns={grnCols} searchPlaceholder="GRN, supplier, delivery ref…" rowHref={(r) => `/inventory/receipts/${r.id}`} defaultSort={{ key: "date", dir: "desc" }}
            filters={[{ key: "supplier_id", label: "Supplier", kind: "lookup", lookup: "suppliers" }, { key: "date_from", label: "From", kind: "date" }, { key: "date_to", label: "To", kind: "date" }]} />
        </TabsContent>
        <TabsContent value="allocations">
          <DataTable<Alloc> endpoint="/inventory/allocations" queryKey="inventory" columns={allocCols} searchPlaceholder="SKU or customer…"
            filters={[{ key: "status", label: "Status", kind: "options", options: ["allocated", "fulfilled", "released"].map((t) => ({ value: t, label: humanize(t) })) }]} />
        </TabsContent>
      </Tabs>
      {s && s.locations.length > 0 && (
        <Card className="mt-5"><CardContent className="flex flex-wrap gap-6 py-4 text-sm">
          {s.locations.map((l) => <span key={l.id}><span className="text-slate-500">{l.name}{l.is_default ? " (default)" : ""}:</span> <span className="font-medium tabular">{qty(l.units ?? 0)} units</span></span>)}
        </CardContent></Card>
      )}
    </div>
  );
}
