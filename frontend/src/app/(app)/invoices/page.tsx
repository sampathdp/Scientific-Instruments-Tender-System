"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { DataTable, type Column } from "@/components/data/data-table";
import { PageHeader } from "@/components/data/page-header";
import { StatusBadge } from "@/components/data/status-badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/components/auth/auth-provider";
import { date, money } from "@/lib/format";
import type { Invoice } from "@/lib/types-logistics";

const columns: Column<Invoice>[] = [
  { key: "number", header: "Invoice", sortKey: "number", cell: (i) => <span className="font-medium text-teal-800">{i.number}</span> },
  { key: "customer", header: "Customer", cell: (i) => i.customer?.name },
  { key: "po", header: "PO", cell: (i) => i.purchase_order?.number },
  { key: "date", header: "Date", sortKey: "invoice_date", cell: (i) => date(i.invoice_date) },
  { key: "due", header: "Due", sortKey: "due_date", cell: (i) => date(i.due_date) },
  { key: "status", header: "Status", cell: (i) => <StatusBadge status={i.status} label={i.status_label} /> },
  { key: "total", header: "Total (LKR)", sortKey: "total", align: "right", cell: (i) => money(i.total) },
  { key: "outstanding", header: "Outstanding (LKR)", align: "right", cell: (i) => <span className={Number(i.outstanding) > 0 && i.status !== "draft" && i.status !== "cancelled" ? "font-medium text-slate-900" : "text-slate-400"}>{money(i.outstanding)}</span> },
];

export default function InvoicesPage() {
  const { can } = useAuth();
  return (
    <div>
      <PageHeader
        title="Invoices"
        description="Invoices are raised from customer POs (whole or per delivery). Issued invoices cannot be edited; use a credit note to correct them."
        actions={can("invoices.manage") && <Button asChild><Link href="/invoices/new"><Plus /> New invoice</Link></Button>}
      />
      <DataTable<Invoice>
        endpoint="/invoices"
        queryKey="invoices"
        columns={columns}
        searchPlaceholder="Invoice no., customer, PO…"
        rowHref={(i) => `/invoices/${i.id}`}
        defaultSort={{ key: "date", dir: "desc" }}
        filters={[
          { key: "status", label: "Status", kind: "enum", enumKey: "invoice_status" },
          { key: "customer_id", label: "Customer", kind: "lookup", lookup: "customers" },
          { key: "date_from", label: "From", kind: "date" },
          { key: "date_to", label: "To", kind: "date" },
        ]}
      />
    </div>
  );
}
