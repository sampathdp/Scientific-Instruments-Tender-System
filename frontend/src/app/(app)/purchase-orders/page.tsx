"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { DataTable, type Column } from "@/components/data/data-table";
import { PageHeader } from "@/components/data/page-header";
import { StatusBadge } from "@/components/data/status-badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/components/auth/auth-provider";
import { date, money, qty } from "@/lib/format";
import type { PurchaseOrder } from "@/lib/types";

const columns: Column<PurchaseOrder>[] = [
  { key: "number", header: "PO", sortKey: "number", cell: (p) => <div><p className="font-medium text-teal-800">{p.number}</p><p className="text-xs text-slate-500">{p.customer_po_number}</p></div> },
  { key: "customer", header: "Customer", cell: (p) => p.customer?.name },
  { key: "source", header: "Source", cell: (p) => p.quotation?.number ?? <span className="text-slate-400">Direct</span> },
  { key: "date", header: "PO date", sortKey: "po_date", cell: (p) => date(p.po_date) },
  { key: "deadline", header: "Delivery by", sortKey: "delivery_deadline", cell: (p) => date(p.delivery_deadline) },
  { key: "delivered", header: "Delivered", align: "right", cell: (p) => `${qty(p.delivered_qty)} / ${qty(p.ordered_qty)}` },
  { key: "status", header: "Status", cell: (p) => <StatusBadge status={p.status} label={p.status_label} /> },
  { key: "total", header: "Total (LKR)", sortKey: "total", align: "right", cell: (p) => money(p.total) },
];

export default function PurchaseOrdersPage() {
  const { can } = useAuth();
  return (
    <div>
      <PageHeader
        title="Customer purchase orders"
        description="Orders received from customers, from approved quotations or entered directly."
        actions={can("purchase_orders.manage") && <Button asChild><Link href="/purchase-orders/new"><Plus /> Direct PO</Link></Button>}
      />
      <DataTable<PurchaseOrder>
        endpoint="/purchase-orders"
        queryKey="purchase-orders"
        columns={columns}
        searchPlaceholder="PO number, customer PO no., customer…"
        rowHref={(p) => `/purchase-orders/${p.id}`}
        defaultSort={{ key: "date", dir: "desc" }}
        filters={[
          { key: "status", label: "Status", kind: "enum", enumKey: "purchase_order_status" },
          { key: "customer_id", label: "Customer", kind: "lookup", lookup: "customers" },
          { key: "date_from", label: "From", kind: "date" },
          { key: "date_to", label: "To", kind: "date" },
        ]}
      />
    </div>
  );
}
