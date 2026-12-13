"use client";

import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CalendarClock, PackageX } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";
import { ChartCard } from "@/components/dashboard/chart-card";
import { PageHeader } from "@/components/data/page-header";
import { ErrorState, LoadingBlock } from "@/components/data/states";
import { StatusBadge } from "@/components/data/status-badge";
import { Stat } from "@/components/data/info-grid";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/components/auth/auth-provider";
import { apiGet } from "@/lib/api";
import { date, money, qty } from "@/lib/format";
import { humanize } from "@/lib/utils";

const ChartFallback = () => <Skeleton className="h-56 w-full" />;
const SalesTrendChart = dynamic(() => import("@/components/dashboard/charts").then((m) => m.SalesTrendChart), { ssr: false, loading: ChartFallback });
const ConversionChart = dynamic(() => import("@/components/dashboard/charts").then((m) => m.ConversionChart), { ssr: false, loading: ChartFallback });
const HBarChart = dynamic(() => import("@/components/dashboard/charts").then((m) => m.HBarChart), { ssr: false, loading: ChartFallback });

interface Dashboard {
  range: { from: string; to: string };
  kpis: {
    total_quotations: number; pending_quotations: number; approved_tenders: number; active_purchase_orders: number;
    pending_deliveries: number; monthly_sales?: string; total_invoiced?: string; outstanding_payments?: string; overdue_amount?: string;
  };
  charts: {
    monthly_sales?: { month: string; sales: number; cost: number; collected: number }[];
    quotation_conversion: { month: string; total: number; won: number; lost: number; rate: number }[];
    tender_status: { status: string; count: number }[];
    po_status: { status: string; count: number }[];
    outstanding_summary?: { bucket: string; amount: number }[];
    product_sales?: { code: string; name: string; revenue: number }[];
  };
  tables: {
    recent_quotations: { id: string; number: string; revision: number; customer: string; quotation_date: string; total: string; status: string }[];
    latest_purchase_orders: { id: string; number: string; customer: string; po_date: string; delivery_deadline: string | null; total: string; status: string }[];
    upcoming_deliveries: { id: string; number: string; customer: string; delivery_deadline: string; status: string; days_left: number }[];
    overdue_invoices?: { id: string; number: string; customer: string; due_date: string; outstanding: string; days_overdue: number }[];
    recent_payments?: { id: string; number: string; customer: string; payment_date: string; method: string; amount: string }[];
  };
  alerts: { low_stock: number; tender_deadlines_7d: number; quotations_expiring_7d: number };
}

function MiniTable({ title, href, headers, rows, empty }: { title: string; href: string; headers: string[]; rows: { key: string; href: string; cells: React.ReactNode[] }[]; empty: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <Link href={href} className="text-xs font-medium text-teal-700 hover:underline">View all</Link>
      </CardHeader>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500">
            <tr>{headers.map((h, i) => <th key={h} className={`px-4 py-2 font-medium ${i === headers.length - 1 ? "text-right" : "text-left"}`}>{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 ? (
              <tr><td colSpan={headers.length} className="px-4 py-6 text-center text-xs text-slate-500">{empty}</td></tr>
            ) : rows.map((r) => (
              <tr key={r.key} className="hover:bg-slate-50">
                {r.cells.map((c, i) => (
                  <td key={i} className={`px-4 py-2 ${i === r.cells.length - 1 ? "text-right tabular" : ""}`}>
                    {i === 0 ? <Link href={r.href} className="font-medium text-teal-800 hover:underline">{c}</Link> : c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

export default function DashboardPage() {
  const { user, can } = useAuth();
  const [range, setRange] = useState<{ from: string; to: string }>({ from: "", to: "" });
  const [applied, setApplied] = useState<{ from?: string; to?: string }>({});
  const { data, isLoading, error } = useQuery({
    queryKey: ["dashboard", applied],
    queryFn: () => apiGet<{ data: Dashboard }>("/dashboard", applied).then((r) => r.data),
  });

  const presets: [string, () => { from: string; to: string }][] = [
    ["This year", () => ({ from: `${new Date().getFullYear()}-01-01`, to: "" })],
    ["Last 90 days", () => { const d = new Date(); d.setDate(d.getDate() - 90); return { from: d.toISOString().slice(0, 10), to: "" }; }],
  ];

  return (
    <div>
      <PageHeader
        title={`Welcome, ${user?.name.split(" ")[0] ?? ""}`}
        description={data ? `Showing ${date(data.range.from)} – ${date(data.range.to)}` : "Business overview"}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {presets.map(([label, fn]) => (
              <Button key={label} size="sm" variant="outline" onClick={() => { const r = fn(); setRange(r); setApplied({ from: r.from || undefined, to: r.to || undefined }); }}>{label}</Button>
            ))}
            <Input type="date" value={range.from} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} className="h-8 w-36 text-xs" aria-label="From date" />
            <span className="text-xs text-slate-400">to</span>
            <Input type="date" value={range.to} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} className="h-8 w-36 text-xs" aria-label="To date" />
            <Button size="sm" onClick={() => setApplied({ from: range.from || undefined, to: range.to || undefined })}>Apply</Button>
          </div>
        }
      />
      {error ? <ErrorState error={error} /> : isLoading || !data ? <LoadingBlock rows={8} /> : (
        <div className="space-y-5">
          {(data.alerts.low_stock > 0 || data.alerts.tender_deadlines_7d > 0 || data.alerts.quotations_expiring_7d > 0) && (
            <div className="flex flex-wrap gap-2">
              {data.alerts.tender_deadlines_7d > 0 && (
                <Link href="/tenders" className="flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-900 hover:bg-amber-100">
                  <CalendarClock className="size-4" /> {data.alerts.tender_deadlines_7d} tender deadline(s) in the next 7 days
                </Link>
              )}
              {data.alerts.quotations_expiring_7d > 0 && (
                <Link href="/quotations" className="flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-900 hover:bg-amber-100">
                  <AlertTriangle className="size-4" /> {data.alerts.quotations_expiring_7d} quotation(s) expiring within 7 days
                </Link>
              )}
              {data.alerts.low_stock > 0 && can("inventory.view") && (
                <Link href="/inventory" className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-800 hover:bg-red-100">
                  <PackageX className="size-4" /> {data.alerts.low_stock} product(s) below minimum stock
                </Link>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
            <Stat label="Quotations (period)" value={qty(data.kpis.total_quotations)} hint={`${data.kpis.pending_quotations} pending approval or submission`} />
            <Stat label="Tenders awarded" value={qty(data.kpis.approved_tenders)} />
            <Stat label="Active customer POs" value={qty(data.kpis.active_purchase_orders)} />
            <Stat label="Pending deliveries" value={qty(data.kpis.pending_deliveries)} tone={data.kpis.pending_deliveries ? "warn" : "default"} />
            {data.kpis.monthly_sales !== undefined && <Stat label="Sales this month (LKR)" value={money(data.kpis.monthly_sales)} hint="Issued invoices, excl. tax" />}
            {data.kpis.total_invoiced !== undefined && <Stat label="Invoiced in period (LKR)" value={money(data.kpis.total_invoiced)} />}
            {data.kpis.outstanding_payments !== undefined && <Stat label="Outstanding receivables (LKR)" value={money(data.kpis.outstanding_payments)} />}
            {data.kpis.overdue_amount !== undefined && <Stat label="Overdue (LKR)" value={money(data.kpis.overdue_amount)} tone={Number(data.kpis.overdue_amount) > 0 ? "danger" : "default"} />}
          </div>

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
            {!!data.charts.monthly_sales?.length && (
              <ChartCard
                className="xl:col-span-2"
                title="Monthly sales, cost and collections"
                subtitle="Last 12 months · issued invoices excl. tax vs cost of goods sold, and payments received (LKR)"
                table={{ headers: ["Month", "Sales", "Cost", "Collected"], rows: data.charts.monthly_sales.map((r) => [r.month, money(r.sales), money(r.cost), money(r.collected)]) }}
              >
                <SalesTrendChart data={data.charts.monthly_sales} />
              </ChartCard>
            )}
            <ChartCard
              title="Quotation win rate"
              subtitle="Approved ÷ decided quotations, by quotation month"
              table={{ headers: ["Month", "Quotations", "Won", "Lost", "Win rate"], rows: data.charts.quotation_conversion.map((r) => [r.month, r.total, r.won, r.lost, `${r.rate}%`]) }}
            >
              <ConversionChart data={data.charts.quotation_conversion} />
            </ChartCard>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 xl:grid-cols-4">
            <ChartCard title="Tenders by status" table={{ headers: ["Status", "Tenders"], rows: data.charts.tender_status.map((r) => [humanize(r.status), r.count]) }}>
              <HBarChart data={[...data.charts.tender_status].sort((a, b) => b.count - a.count).map((r) => ({ label: humanize(r.status), value: r.count }))} valueLabel="Tenders" />
            </ChartCard>
            <ChartCard title="Customer POs by status" table={{ headers: ["Status", "POs"], rows: data.charts.po_status.map((r) => [humanize(r.status), r.count]) }}>
              <HBarChart data={[...data.charts.po_status].sort((a, b) => b.count - a.count).map((r) => ({ label: humanize(r.status), value: r.count }))} valueLabel="Purchase orders" />
            </ChartCard>
            {!!data.charts.outstanding_summary?.length && (
              <ChartCard title="Receivables ageing" subtitle="Outstanding by days past due (LKR)" table={{ headers: ["Bucket", "Amount"], rows: data.charts.outstanding_summary.map((r) => [r.bucket, money(r.amount)]) }}>
                <HBarChart data={data.charts.outstanding_summary.map((r) => ({ label: r.bucket, value: r.amount }))} valueLabel="Outstanding" isMoney />
              </ChartCard>
            )}
            {!!data.charts.product_sales?.length && (
              <ChartCard title="Top products by revenue" subtitle="Period, excl. tax (LKR)" table={{ headers: ["Product", "Revenue"], rows: data.charts.product_sales.map((r) => [`${r.code} ${r.name}`, money(r.revenue)]) }}>
                <HBarChart data={data.charts.product_sales.slice(0, 6).map((r) => ({ label: r.name.length > 22 ? `${r.name.slice(0, 21)}…` : r.name, value: r.revenue }))} valueLabel="Revenue" isMoney />
              </ChartCard>
            )}
          </div>

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            <MiniTable
              title="Recent quotations" href="/quotations" headers={["Number", "Customer", "Status", "Total (LKR)"]} empty="No quotations yet."
              rows={data.tables.recent_quotations.map((q) => ({ key: q.id, href: `/quotations/${q.id}`, cells: [q.revision ? `${q.number} Rev.${q.revision}` : q.number, q.customer, <StatusBadge key="s" status={q.status} />, money(q.total)] }))}
            />
            <MiniTable
              title="Latest customer POs" href="/purchase-orders" headers={["PO", "Customer", "Status", "Total (LKR)"]} empty="No purchase orders yet."
              rows={data.tables.latest_purchase_orders.map((p) => ({ key: p.id, href: `/purchase-orders/${p.id}`, cells: [p.number, p.customer, <StatusBadge key="s" status={p.status} />, money(p.total)] }))}
            />
            <MiniTable
              title="Upcoming delivery deadlines" href="/purchase-orders" headers={["PO", "Customer", "Deadline", "Days left"]} empty="No open delivery deadlines."
              rows={data.tables.upcoming_deliveries.map((d) => ({ key: d.id, href: `/purchase-orders/${d.id}`, cells: [d.number, d.customer, date(d.delivery_deadline), d.days_left < 0 ? <span key="d" className="font-medium text-red-700">{Math.abs(d.days_left)} overdue</span> : d.days_left] }))}
            />
            {data.tables.overdue_invoices && (
              <MiniTable
                title="Overdue invoices" href="/invoices" headers={["Invoice", "Customer", "Days overdue", "Outstanding (LKR)"]} empty="No overdue invoices."
                rows={data.tables.overdue_invoices.map((i) => ({ key: i.id, href: `/invoices/${i.id}`, cells: [i.number, i.customer, i.days_overdue, money(i.outstanding)] }))}
              />
            )}
            {data.tables.recent_payments && (
              <MiniTable
                title="Recent payments" href="/payments" headers={["Receipt", "Customer", "Date", "Amount (LKR)"]} empty="No payments recorded."
                rows={data.tables.recent_payments.map((p) => ({ key: p.id, href: `/payments/${p.id}`, cells: [p.number, p.customer, date(p.payment_date), money(p.amount)] }))}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
