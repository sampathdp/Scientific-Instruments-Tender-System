"use client";

import { Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { DataTable, type Column } from "@/components/data/data-table";
import { PageHeader } from "@/components/data/page-header";
import { ServiceForm, type Product, type Service } from "@/components/masters/product-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/components/auth/auth-provider";
import { money, percent } from "@/lib/format";

const productColumns: Column<Product>[] = [
  { key: "sku", header: "SKU", sortKey: "sku", cell: (p) => <span className="font-medium text-teal-800">{p.sku}</span> },
  { key: "name", header: "Product", sortKey: "name", cell: (p) => <div><p>{p.name}</p><p className="text-xs text-slate-500">{[p.brand, p.model].filter(Boolean).join(" · ")}</p></div> },
  { key: "category", header: "Category", cell: (p) => p.category?.name ?? "—" },
  { key: "tracking", header: "Tracking", cell: (p) => (p.is_serialized ? <Badge tone="violet">Serialised</Badge> : p.track_batches ? <Badge tone="sky">Batch</Badge> : "—") },
  { key: "tax", header: "Tax", cell: (p) => (p.tax_rate ? percent(p.tax_rate.rate) : "—") },
  { key: "cost", header: "Avg. cost (LKR)", align: "right", cell: (p) => money(p.average_cost) },
  { key: "price", header: "Price (LKR)", sortKey: "selling_price", align: "right", cell: (p) => money(p.selling_price) },
  { key: "active", header: "", cell: (p) => (!p.is_active ? <Badge>Inactive</Badge> : null) },
];

export default function ProductsPage() {
  const { can } = useAuth();
  const [editing, setEditing] = useState<Service | "new" | null>(null);
  const manage = can("products.manage");
  const serviceColumns: Column<Service>[] = [
    { key: "code", header: "Code", sortKey: "code", cell: (s) => <span className="font-medium">{s.code}</span> },
    { key: "name", header: "Service", sortKey: "name", cell: (s) => <div><p>{s.name}</p><p className="line-clamp-1 text-xs text-slate-500">{s.description}</p></div> },
    { key: "category", header: "Category", cell: (s) => s.category?.name ?? "—" },
    { key: "unit", header: "Unit", cell: (s) => s.unit ?? "—" },
    { key: "tax", header: "Tax", cell: (s) => (s.tax_rate ? percent(s.tax_rate.rate) : "—") },
    { key: "price", header: "Price (LKR)", sortKey: "selling_price", align: "right", cell: (s) => money(s.selling_price) },
    { key: "active", header: "", cell: (s) => (!s.is_active ? <Badge>Inactive</Badge> : null) },
    ...(manage ? [{ key: "edit", header: "", cell: (s: Service) => <Button size="icon" variant="ghost" onClick={() => setEditing(s)} aria-label={`Edit ${s.name}`}><Pencil className="text-slate-500" /></Button> }] : []),
  ];

  return (
    <div>
      <PageHeader title="Products & services" description="Catalogue with configurable tax rates. Prices are defaults; quotations snapshot them at the time of quoting."
        actions={manage && (
          <>
            <Button variant="outline" onClick={() => setEditing("new")}><Plus /> New service</Button>
            <Button asChild><Link href="/products/new"><Plus /> New product</Link></Button>
          </>
        )} />
      <Tabs defaultValue="products">
        <TabsList><TabsTrigger value="products">Products</TabsTrigger><TabsTrigger value="services">Services</TabsTrigger></TabsList>
        <TabsContent value="products">
          <DataTable<Product> endpoint="/products" queryKey="products" columns={productColumns} searchPlaceholder="SKU, name, brand, model…"
            rowHref={(p) => `/products/${p.id}`} defaultSort={{ key: "sku", dir: "asc" }}
            filters={[
              { key: "category_id", label: "Category", kind: "lookup", lookup: "categories" },
              { key: "is_active", label: "Status", kind: "options", options: [{ value: "1", label: "Active" }, { value: "0", label: "Inactive" }] },
            ]} />
        </TabsContent>
        <TabsContent value="services">
          <DataTable<Service> endpoint="/services" queryKey="services" columns={serviceColumns} searchPlaceholder="Code or name…" defaultSort={{ key: "code", dir: "asc" }} />
        </TabsContent>
      </Tabs>
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        {editing !== null && (
          <DialogContent title={editing === "new" ? "New service" : `Edit ${editing.name}`} wide>
            <ServiceForm service={editing === "new" ? undefined : editing} onDone={() => setEditing(null)} />
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
