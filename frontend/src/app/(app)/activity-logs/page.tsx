"use client";

import { DataTable, type Column } from "@/components/data/data-table";
import { PageHeader } from "@/components/data/page-header";
import { RequirePermission } from "@/components/data/require-permission";
import { Badge } from "@/components/ui/badge";
import { datetime } from "@/lib/format";
import { humanize } from "@/lib/utils";

interface Log { id: string; action: string; module: string; subject_type: string | null; subject_label: string | null; description: string | null; changes: Record<string, unknown> | null; ip_address: string | null; created_at: string; user?: { name: string } | null }

function Changes({ c }: { c: Record<string, unknown> | null }) {
  if (!c || Object.keys(c).length === 0) return null;
  return (
    <details className="mt-1 text-xs text-slate-600">
      <summary className="cursor-pointer text-teal-700">{Object.keys(c).length} change{Object.keys(c).length === 1 ? "" : "s"}</summary>
      <ul className="mt-1 space-y-0.5">
        {Object.entries(c).map(([k, v]) => {
          const ov = v && typeof v === "object" && "old" in (v as object) ? (v as { old: unknown; new: unknown }) : null;
          return <li key={k}><span className="font-medium">{humanize(k)}:</span> {ov ? <>{String(ov.old ?? "—")} → {String(ov.new ?? "—")}</> : Array.isArray(v) ? v.join(", ") || "—" : JSON.stringify(v)}</li>;
        })}
      </ul>
    </details>
  );
}

const cols: Column<Log>[] = [
  { key: "created_at", header: "When", sortKey: "created_at", cell: (r) => <span className="whitespace-nowrap">{datetime(r.created_at)}</span> },
  { key: "user", header: "User", cell: (r) => r.user?.name ?? "System" },
  { key: "module", header: "Module", cell: (r) => <Badge tone="gray">{humanize(r.module)}</Badge> },
  { key: "action", header: "Action", cell: (r) => humanize(r.action) },
  { key: "subject", header: "Record", cell: (r) => r.subject_label ?? "—" },
  { key: "description", header: "Details", cell: (r) => <div className="max-w-md"><p>{r.description}</p><Changes c={r.changes} /></div> },
  { key: "ip", header: "IP", cell: (r) => <span className="text-xs text-slate-500">{r.ip_address}</span> },
];

const MODULES = ["auth", "users", "settings", "customers", "suppliers", "products", "tenders", "quotations", "purchase_orders", "purchasing", "inventory", "deliveries", "invoices", "payments"];

export default function ActivityLogsPage() {
  return (
    <RequirePermission permission="activity_logs.view">
      <PageHeader title="Activity log" description="Audit trail of sign-ins, record changes, approvals, status transitions and financial postings. Passwords and tokens are never logged." />
      <DataTable<Log> endpoint="/activity-logs" queryKey="activity" columns={cols} searchPlaceholder="Action, record, description or user…" defaultSort={{ key: "created_at", dir: "desc" }}
        filters={[
          { key: "module", label: "Module", kind: "options", options: MODULES.map((m) => ({ value: m, label: humanize(m) })) },
          { key: "user_id", label: "User", kind: "lookup", lookup: "users" },
          { key: "date_from", label: "From", kind: "date" }, { key: "date_to", label: "To", kind: "date" },
        ]} />
    </RequirePermission>
  );
}
