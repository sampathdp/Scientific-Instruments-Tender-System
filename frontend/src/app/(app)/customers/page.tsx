"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { DataTable, type Column } from "@/components/data/data-table";
import { PageHeader } from "@/components/data/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Customer } from "@/components/masters/customer-form";
import { useAuth } from "@/components/auth/auth-provider";
import { money } from "@/lib/format";
import { humanize } from "@/lib/utils";

const columns: Column<Customer>[] = [
  { key: "code", header: "Code", sortKey: "code", cell: (c) => <span className="font-medium text-teal-800">{c.code}</span> },
  { key: "name", header: "Name", sortKey: "name", cell: (c) => c.name },
  { key: "type", header: "Type", cell: (c) => humanize(c.institution_type) },
  { key: "city", header: "City", sortKey: "city", cell: (c) => c.city ?? "—" },
  { key: "contact", header: "Contact", cell: (c) => <div><p>{c.contact_person ?? "—"}</p><p className="text-xs text-slate-500">{c.phone}</p></div> },
  { key: "terms", header: "Terms", align: "right", cell: (c) => (c.payment_terms_days !== null ? `${c.payment_terms_days} d` : "—") },
  { key: "outstanding", header: "Outstanding (LKR)", align: "right", cell: (c) => (c.outstanding !== undefined ? money(c.outstanding) : "—") },
  { key: "active", header: "", cell: (c) => (!c.is_active ? <Badge>Inactive</Badge> : null) },
];

export default function CustomersPage() {
  const { can } = useAuth();
  return (
    <div>
      <PageHeader
        title="Customers"
        description="Hospitals and healthcare institutions (fictional demo records)."
        actions={can("customers.manage") && <Button asChild><Link href="/customers/new"><Plus /> New customer</Link></Button>}
      />
      <DataTable<Customer>
        endpoint="/customers"
        queryKey="customers"
        columns={columns}
        searchPlaceholder="Name, code, contact, email, city…"
        rowHref={(c) => `/customers/${c.id}`}
        defaultSort={{ key: "name", dir: "asc" }}
        filters={[
          { key: "institution_type", label: "Type", kind: "enum", enumKey: "institution_type" },
          { key: "is_active", label: "Status", kind: "options", options: [{ value: "1", label: "Active" }, { value: "0", label: "Inactive" }] },
        ]}
      />
    </div>
  );
}
