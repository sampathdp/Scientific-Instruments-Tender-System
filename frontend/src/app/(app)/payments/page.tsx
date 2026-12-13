"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { DataTable, type Column } from "@/components/data/data-table";
import { PageHeader } from "@/components/data/page-header";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/components/auth/auth-provider";
import { date, money } from "@/lib/format";
import type { Payment } from "@/lib/types-logistics";
import { humanize } from "@/lib/utils";

const columns: Column<Payment>[] = [
  { key: "number", header: "Receipt", sortKey: "number", cell: (p) => <span className="font-medium text-teal-800">{p.number}</span> },
  { key: "customer", header: "Customer", cell: (p) => p.customer?.name },
  { key: "date", header: "Date", sortKey: "payment_date", cell: (p) => date(p.payment_date) },
  { key: "method", header: "Method", cell: (p) => humanize(p.method) },
  { key: "ref", header: "Reference", cell: (p) => p.bank_reference ?? p.cheque_no ?? "—" },
  { key: "by", header: "Received by", cell: (p) => (p as Payment & { receiver?: { name: string } }).receiver?.name ?? "—" },
  { key: "amount", header: "Amount (LKR)", sortKey: "amount", align: "right", cell: (p) => money(p.amount) },
];

export default function PaymentsPage() {
  const { can } = useAuth();
  return (
    <div>
      <PageHeader
        title="Customer payments"
        description="Receipts allocated against issued invoices."
        actions={can("payments.manage") && <Button asChild><Link href="/payments/new"><Plus /> Record payment</Link></Button>}
      />
      <DataTable<Payment>
        endpoint="/payments"
        queryKey="payments"
        columns={columns}
        searchPlaceholder="Receipt no., reference, customer…"
        rowHref={(p) => `/payments/${p.id}`}
        defaultSort={{ key: "date", dir: "desc" }}
        filters={[
          { key: "customer_id", label: "Customer", kind: "lookup", lookup: "customers" },
          { key: "method", label: "Method", kind: "enum", enumKey: "payment_method" },
          { key: "date_from", label: "From", kind: "date" },
          { key: "date_to", label: "To", kind: "date" },
        ]}
      />
    </div>
  );
}
