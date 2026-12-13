"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { DataTable, type Column } from "@/components/data/data-table";
import { PageHeader } from "@/components/data/page-header";
import { StatusBadge } from "@/components/data/status-badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/components/auth/auth-provider";
import { date, money } from "@/lib/format";
import type { Quotation } from "@/lib/types";

const columns: Column<Quotation>[] = [
  { key: "number", header: "Quotation", sortKey: "number", cell: (q) => <span className="font-medium text-teal-800">{q.display_number}</span> },
  { key: "customer", header: "Customer", cell: (q) => q.customer?.name },
  { key: "tender", header: "Tender ref.", cell: (q) => q.tender?.reference_no ?? "—" },
  { key: "salesperson", header: "Salesperson", cell: (q) => q.salesperson?.name ?? "—" },
  { key: "date", header: "Date", sortKey: "quotation_date", cell: (q) => date(q.quotation_date) },
  { key: "expiry", header: "Valid until", sortKey: "expiry_date", cell: (q) => date(q.expiry_date) },
  { key: "status", header: "Status", cell: (q) => <StatusBadge status={q.status} label={q.status_label} /> },
  { key: "total", header: "Total (LKR)", sortKey: "total", align: "right", cell: (q) => money(q.total) },
];

export default function QuotationsPage() {
  const { can } = useAuth();
  return (
    <div>
      <PageHeader
        title="Quotations"
        description="Prepare, approve and track quotations and their revisions."
        actions={can("quotations.manage") && <Button asChild><Link href="/quotations/new"><Plus /> New quotation</Link></Button>}
      />
      <DataTable<Quotation>
        endpoint="/quotations"
        queryKey="quotations"
        columns={columns}
        searchPlaceholder="Number, customer, tender ref…"
        rowHref={(q) => `/quotations/${q.id}`}
        defaultSort={{ key: "date", dir: "desc" }}
        filters={[
          { key: "status", label: "Status", kind: "enum", enumKey: "quotation_status" },
          { key: "customer_id", label: "Customer", kind: "lookup", lookup: "customers" },
          { key: "salesperson_id", label: "Salesperson", kind: "lookup", lookup: "salespeople" },
          { key: "date_from", label: "From", kind: "date" },
          { key: "date_to", label: "To", kind: "date" },
        ]}
      />
    </div>
  );
}
