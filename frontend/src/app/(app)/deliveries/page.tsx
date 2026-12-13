"use client";

import { DataTable, type Column } from "@/components/data/data-table";
import { PageHeader } from "@/components/data/page-header";
import { StatusBadge } from "@/components/data/status-badge";
import { date } from "@/lib/format";
import type { Delivery } from "@/lib/types-logistics";

interface DeliveryRow extends Delivery {
  purchase_order?: { id: string; number: string; customer_po_number: string; delivery_deadline: string | null };
}

const columns: Column<DeliveryRow>[] = [
  { key: "number", header: "Delivery note", sortKey: "number", cell: (d) => <span className="font-medium text-teal-800">{d.number}</span> },
  { key: "po", header: "Customer PO", cell: (d) => d.purchase_order?.number },
  { key: "customer", header: "Customer", cell: (d) => d.customer?.name },
  { key: "scheduled", header: "Scheduled", sortKey: "scheduled_date", cell: (d) => date(d.scheduled_date) },
  { key: "delivered", header: "Delivered", sortKey: "delivered_date", cell: (d) => date(d.delivered_date) },
  { key: "install", header: "Installation", cell: (d) => (d.requires_installation ? "Required" : "—") },
  { key: "status", header: "Status", cell: (d) => <StatusBadge status={d.status} label={d.status_label} /> },
];

export default function DeliveriesPage() {
  return (
    <div>
      <PageHeader title="Deliveries" description="Delivery notes, dispatch, proof of delivery and installation. New deliveries are started from a customer PO." />
      <DataTable<DeliveryRow>
        endpoint="/deliveries"
        queryKey="deliveries"
        columns={columns}
        searchPlaceholder="Delivery note, PO, customer…"
        rowHref={(d) => `/deliveries/${d.id}`}
        defaultSort={{ key: "scheduled", dir: "desc" }}
        filters={[
          { key: "status", label: "Status", kind: "enum", enumKey: "delivery_status" },
          { key: "customer_id", label: "Customer", kind: "lookup", lookup: "customers" },
          { key: "date_from", label: "Scheduled from", kind: "date" },
          { key: "date_to", label: "to", kind: "date" },
        ]}
      />
    </div>
  );
}
