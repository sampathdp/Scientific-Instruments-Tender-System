"use client";

import { useQuery } from "@tanstack/react-query";
import { BarChart3, Lock } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/data/page-header";
import { ErrorState, LoadingBlock } from "@/components/data/states";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { apiGet } from "@/lib/api";

interface ReportDef { key: string; title: string; financial: boolean; allowed: boolean }

const BLURB: Record<string, string> = {
  "quotation-status": "Quotations by status with values and conversion.",
  "tender-performance": "Tenders submitted, awarded and lost; win rate and values.",
  "purchase-orders": "Customer purchase orders with delivery and invoicing progress.",
  "monthly-sales": "Invoiced sales per month: gross, discounts, net, tax and collections.",
  "yearly-sales": "Invoiced sales per year with collections.",
  "invoice-aging": "Outstanding invoices in aging buckets as at a date.",
  "outstanding-payments": "Outstanding receivables by customer.",
  "supplier-purchasing": "Supplier POs, receipts, invoices and payables by supplier.",
  "product-sales": "Quantities and net sales per product.",
  "product-profitability": "Net sales, cost of goods and gross margin per product.",
  "salesperson-performance": "Quotations, wins and invoiced sales per salesperson.",
  "customer-sales": "Invoiced sales, collections and balances per customer.",
  "delivery-performance": "Deliveries on time vs late against customer deadlines.",
  "stock-movements": "Stock ledger movements by product and type.",
  "business-profitability": "Net sales, credit notes, cost and gross profit for the period.",
};

export default function ReportsPage() {
  const { data, error } = useQuery({ queryKey: ["reports", "index"], queryFn: () => apiGet<{ data: ReportDef[] }>("/reports").then((r) => r.data) });
  if (error) return <ErrorState error={error} />;
  return (
    <div>
      <PageHeader title="Reports" description="All figures are calculated by the server from posted records. Export any report to CSV or PDF." />
      {!data ? <LoadingBlock rows={5} /> : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {data.map((r) => {
            const body = (
              <Card className={r.allowed ? "h-full transition hover:border-teal-300 hover:shadow" : "h-full opacity-60"}>
                <CardContent className="flex h-full gap-3 py-4">
                  {r.allowed ? <BarChart3 className="mt-0.5 size-5 shrink-0 text-teal-700" /> : <Lock className="mt-0.5 size-5 shrink-0 text-slate-400" />}
                  <div>
                    <p className="font-medium text-slate-900">{r.title}</p>
                    <p className="mt-0.5 text-sm text-slate-500">{BLURB[r.key]}</p>
                    <div className="mt-2 flex gap-1.5">
                      {r.financial && <Badge tone="violet">Financial</Badge>}
                      {!r.allowed && <Badge tone="gray">No access for your role</Badge>}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
            return r.allowed ? <Link key={r.key} href={`/reports/${r.key}`}>{body}</Link> : <div key={r.key} aria-disabled>{body}</div>;
          })}
        </div>
      )}
    </div>
  );
}
