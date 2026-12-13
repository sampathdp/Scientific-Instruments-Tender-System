"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { DataTable, type Column } from "@/components/data/data-table";
import { PageHeader } from "@/components/data/page-header";
import { StatusBadge } from "@/components/data/status-badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/components/auth/auth-provider";
import { date, money } from "@/lib/format";
import { humanize } from "@/lib/utils";

interface Ref { id: string; number: string; name?: string }
interface PR { id: string; number: string; request_date: string; required_date: string | null; status: string; items_count: number; supplier_quotations_count: number; purchase_order?: Ref | null; requester?: { name: string } }
interface SQ { id: string; number: string; supplier_reference: string | null; quotation_date: string; valid_until: string | null; lead_time_days: number | null; status: string; total: string; supplier?: { name: string }; purchase_request?: Ref | null }
interface SPO { id: string; number: string; order_date: string; expected_date: string | null; status: string; status_label?: string; total: string; supplier?: { name: string }; purchase_order?: Ref | null }
interface SINV { id: string; number: string; supplier_invoice_number: string; invoice_date: string; due_date: string; total: string; paid_amount: string; status: string; supplier?: { name: string }; supplier_purchase_order?: Ref | null }
interface SPAY { id: string; number: string; payment_date: string; method: string; amount: string; reference: string | null; supplier?: { name: string }; supplier_invoice?: { id: string; number: string; supplier_invoice_number: string } }

const prCols: Column<PR>[] = [
  { key: "number", header: "Request", sortKey: "number", cell: (r) => <span className="font-medium text-teal-800">{r.number}</span> },
  { key: "po", header: "For customer PO", cell: (r) => r.purchase_order?.number ?? "Stock" },
  { key: "date", header: "Requested", sortKey: "request_date", cell: (r) => date(r.request_date) },
  { key: "req", header: "Required by", cell: (r) => date(r.required_date) },
  { key: "lines", header: "Lines", align: "right", cell: (r) => r.items_count },
  { key: "sq", header: "Quotes", align: "right", cell: (r) => r.supplier_quotations_count },
  { key: "by", header: "Requested by", cell: (r) => r.requester?.name },
  { key: "status", header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
];
const sqCols: Column<SQ>[] = [
  { key: "number", header: "Supplier quote", sortKey: "number", cell: (r) => <div><p className="font-medium text-teal-800">{r.number}</p><p className="text-xs text-slate-500">{r.supplier_reference}</p></div> },
  { key: "supplier", header: "Supplier", cell: (r) => r.supplier?.name },
  { key: "pr", header: "Request", cell: (r) => r.purchase_request?.number ?? "—" },
  { key: "date", header: "Date", sortKey: "quotation_date", cell: (r) => date(r.quotation_date) },
  { key: "valid", header: "Valid until", cell: (r) => date(r.valid_until) },
  { key: "lead", header: "Lead time", align: "right", cell: (r) => (r.lead_time_days !== null ? `${r.lead_time_days} d` : "—") },
  { key: "status", header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
  { key: "total", header: "Total (LKR)", sortKey: "total", align: "right", cell: (r) => money(r.total) },
];
const spoCols: Column<SPO>[] = [
  { key: "number", header: "Supplier PO", sortKey: "number", cell: (r) => <span className="font-medium text-teal-800">{r.number}</span> },
  { key: "supplier", header: "Supplier", cell: (r) => r.supplier?.name },
  { key: "po", header: "Customer PO", cell: (r) => r.purchase_order?.number ?? "Stock" },
  { key: "date", header: "Ordered", sortKey: "order_date", cell: (r) => date(r.order_date) },
  { key: "expected", header: "Expected", cell: (r) => date(r.expected_date) },
  { key: "status", header: "Status", cell: (r) => <StatusBadge status={r.status} label={r.status_label} /> },
  { key: "total", header: "Total (LKR)", sortKey: "total", align: "right", cell: (r) => money(r.total) },
];
const sinvCols: Column<SINV>[] = [
  { key: "number", header: "Our ref.", sortKey: "number", cell: (r) => <div><p className="font-medium text-teal-800">{r.number}</p><p className="text-xs text-slate-500">Supplier inv. {r.supplier_invoice_number}</p></div> },
  { key: "supplier", header: "Supplier", cell: (r) => r.supplier?.name },
  { key: "spo", header: "Supplier PO", cell: (r) => r.supplier_purchase_order?.number ?? "—" },
  { key: "date", header: "Invoice date", sortKey: "invoice_date", cell: (r) => date(r.invoice_date) },
  { key: "due", header: "Due", sortKey: "due_date", cell: (r) => date(r.due_date) },
  { key: "status", header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
  { key: "total", header: "Total (LKR)", sortKey: "total", align: "right", cell: (r) => money(r.total) },
  { key: "outstanding", header: "Payable (LKR)", align: "right", cell: (r) => money(Number(r.total) - Number(r.paid_amount)) },
];
const spayCols: Column<SPAY>[] = [
  { key: "number", header: "Payment", sortKey: "number", cell: (r) => <span className="font-medium">{r.number}</span> },
  { key: "supplier", header: "Supplier", cell: (r) => r.supplier?.name },
  { key: "inv", header: "Supplier invoice", cell: (r) => (r.supplier_invoice ? <Link href={`/purchasing/invoices/${r.supplier_invoice.id}`} className="text-teal-800 hover:underline">{r.supplier_invoice.supplier_invoice_number}</Link> : "—") },
  { key: "date", header: "Date", sortKey: "payment_date", cell: (r) => date(r.payment_date) },
  { key: "method", header: "Method", cell: (r) => humanize(r.method) },
  { key: "ref", header: "Reference", cell: (r) => r.reference ?? "—" },
  { key: "amount", header: "Amount (LKR)", sortKey: "amount", align: "right", cell: (r) => money(r.amount) },
];

export default function PurchasingPage() {
  const { can } = useAuth();
  const manage = can("purchasing.manage");
  return (
    <div>
      <PageHeader title="Purchasing" description="Purchase requests, supplier quotations and comparison, supplier POs, goods receipts, supplier invoices and payments."
        actions={manage && (
          <>
            <Button variant="outline" asChild><Link href="/purchasing/requests/new"><Plus /> Purchase request</Link></Button>
            <Button asChild><Link href="/purchasing/orders/new"><Plus /> Supplier PO</Link></Button>
          </>
        )} />
      <Tabs defaultValue="orders">
        <TabsList>
          <TabsTrigger value="requests">Purchase requests</TabsTrigger>
          <TabsTrigger value="quotations">Supplier quotations</TabsTrigger>
          <TabsTrigger value="orders">Supplier POs</TabsTrigger>
          <TabsTrigger value="invoices">Supplier invoices</TabsTrigger>
          <TabsTrigger value="payments">Supplier payments</TabsTrigger>
        </TabsList>
        <TabsContent value="requests">
          <DataTable<PR> endpoint="/purchasing/purchase-requests" queryKey="purchasing" columns={prCols} searchPlaceholder="Request number…" rowHref={(r) => `/purchasing/requests/${r.id}`}
            filters={[{ key: "status", label: "Status", kind: "options", options: ["open", "quoting", "ordered", "closed", "cancelled"].map((s) => ({ value: s, label: humanize(s) })) }]} />
        </TabsContent>
        <TabsContent value="quotations">
          <DataTable<SQ> endpoint="/purchasing/supplier-quotations" queryKey="purchasing" columns={sqCols} searchPlaceholder="Quote number, supplier ref…" rowHref={(r) => `/purchasing/supplier-quotations/${r.id}`}
            filters={[{ key: "status", label: "Status", kind: "options", options: ["received", "accepted", "rejected"].map((s) => ({ value: s, label: humanize(s) })) }, { key: "supplier_id", label: "Supplier", kind: "lookup", lookup: "suppliers" }]} />
        </TabsContent>
        <TabsContent value="orders">
          <DataTable<SPO> endpoint="/purchasing/supplier-purchase-orders" queryKey="purchasing" columns={spoCols} searchPlaceholder="Supplier PO number…" rowHref={(r) => `/purchasing/orders/${r.id}`} defaultSort={{ key: "date", dir: "desc" }}
            filters={[{ key: "status", label: "Status", kind: "enum", enumKey: "supplier_po_status" }, { key: "supplier_id", label: "Supplier", kind: "lookup", lookup: "suppliers" }]} />
        </TabsContent>
        <TabsContent value="invoices">
          <DataTable<SINV> endpoint="/purchasing/supplier-invoices" queryKey="purchasing" columns={sinvCols} searchPlaceholder="Invoice number…" rowHref={(r) => `/purchasing/invoices/${r.id}`}
            filters={[{ key: "status", label: "Status", kind: "options", options: ["unpaid", "partially_paid", "paid"].map((s) => ({ value: s, label: humanize(s) })) }, { key: "supplier_id", label: "Supplier", kind: "lookup", lookup: "suppliers" }]} />
        </TabsContent>
        <TabsContent value="payments">
          <DataTable<SPAY> endpoint="/purchasing/supplier-payments" queryKey="purchasing" columns={spayCols} searchPlaceholder="Payment number, reference…"
            filters={[{ key: "supplier_id", label: "Supplier", kind: "lookup", lookup: "suppliers" }, { key: "date_from", label: "From", kind: "date" }, { key: "date_to", label: "To", kind: "date" }]} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
