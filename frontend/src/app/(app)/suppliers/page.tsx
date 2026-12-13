"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { DataTable, type Column } from "@/components/data/data-table";
import { PageHeader } from "@/components/data/page-header";
import type { Supplier } from "@/components/masters/supplier-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/components/auth/auth-provider";
import { money } from "@/lib/format";

const columns: Column<Supplier>[] = [
  { key: "code", header: "Code", sortKey: "code", cell: (s) => <span className="font-medium text-teal-800">{s.code}</span> },
  { key: "name", header: "Name", sortKey: "name", cell: (s) => s.name },
  { key: "country", header: "Country", cell: (s) => s.country ?? "—" },
  { key: "contact", header: "Contact", cell: (s) => <div><p>{s.contact_person ?? "—"}</p><p className="text-xs text-slate-500">{s.email}</p></div> },
  { key: "terms", header: "Terms", align: "right", cell: (s) => (s.payment_terms_days !== null ? `${s.payment_terms_days} d` : "—") },
  { key: "purchased", header: "Purchased (LKR)", align: "right", cell: (s) => money(s.purchased) },
  { key: "outstanding", header: "Payable (LKR)", align: "right", cell: (s) => money(s.outstanding) },
  { key: "active", header: "", cell: (s) => (!s.is_active ? <Badge>Inactive</Badge> : null) },
];

export default function SuppliersPage() {
  const { can } = useAuth();
  return (
    <div>
      <PageHeader title="Suppliers" description="Manufacturers and distributors (fictional demo records)."
        actions={can("suppliers.manage") && <Button asChild><Link href="/suppliers/new"><Plus /> New supplier</Link></Button>} />
      <DataTable<Supplier>
        endpoint="/suppliers" queryKey="suppliers" columns={columns} searchPlaceholder="Name, code, contact, email…"
        rowHref={(s) => `/suppliers/${s.id}`} defaultSort={{ key: "name", dir: "asc" }}
        filters={[{ key: "is_active", label: "Status", kind: "options", options: [{ value: "1", label: "Active" }, { value: "0", label: "Inactive" }] }]}
      />
    </div>
  );
}
