"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Download, FileText, RotateCcw } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/data/page-header";
import { ErrorState, LoadingBlock } from "@/components/data/states";
import { LookupSelect } from "@/components/forms/lookup-select";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, NativeSelect } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiGet, errorMessage, openFile } from "@/lib/api";
import { date, datetime, money, qty, today } from "@/lib/format";
import { useEnum, type EnumKey } from "@/lib/hooks";
import { cn, humanize } from "@/lib/utils";
import { useRouteParam } from "@/lib/route-param";

type ColType = "text" | "number" | "money" | "date" | "percent";
interface Report {
  key: string; title: string; generated_at: string; filters: Record<string, string>;
  columns: { key: string; label: string; type: ColType }[];
  rows: Record<string, string | number | null>[];
  summary: { label: string; value: string | number; type: ColType }[];
  definitions: string[];
}

type F = "customer" | "supplier" | "salesperson" | "product" | "institution" | "status" | "period" | "asAt";
const FILTERS: Record<string, { f: F[]; status?: EnumKey | { value: string; label: string }[] }> = {
  "quotation-status": { f: ["period", "customer", "salesperson", "institution", "status"], status: "quotation_status" },
  "tender-performance": { f: ["period", "customer", "salesperson", "institution", "status"], status: "tender_status" },
  "purchase-orders": { f: ["period", "customer", "salesperson", "institution", "status"], status: "purchase_order_status" },
  "monthly-sales": { f: ["period", "customer", "salesperson", "product", "institution"] },
  "yearly-sales": { f: ["period", "customer", "salesperson", "product", "institution"] },
  "invoice-aging": { f: ["asAt", "customer", "institution"] },
  "outstanding-payments": { f: ["asAt", "customer", "institution"] },
  "supplier-purchasing": { f: ["period", "supplier"] },
  "product-sales": { f: ["period", "customer", "salesperson", "product", "institution"] },
  "product-profitability": { f: ["period", "customer", "salesperson", "product", "institution"] },
  "salesperson-performance": { f: ["period", "salesperson"] },
  "customer-sales": { f: ["period", "customer", "institution"] },
  "delivery-performance": { f: ["period", "customer", "status"], status: "delivery_status" },
  "stock-movements": { f: ["period", "product", "status"], status: ["receipt", "issue", "return", "adjustment_in", "adjustment_out"].map((v) => ({ value: v, label: humanize(v) })) },
  "business-profitability": { f: ["period", "customer", "institution"] },
};

function fmt(v: string | number | null | undefined, t: ColType) {
  if (v === null || v === undefined || v === "") return "—";
  switch (t) {
    case "money": return money(v);
    case "number": return qty(v);
    case "percent": return `${Number(v).toFixed(1)}%`;
    case "date": return date(String(v));
    default: return String(v);
  }
}

function StatusFilter({ source, value, onChange }: { source: EnumKey | { value: string; label: string }[]; value: string; onChange: (v: string) => void }) {
  const fromEnum = useEnum(typeof source === "string" ? source : "quotation_status");
  const options = typeof source === "string" ? fromEnum : source;
  return (
    <NativeSelect value={value} onChange={(e) => onChange(e.target.value)} aria-label="Status">
      <option value="">All</option>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </NativeSelect>
  );
}

export default function ReportPage() {
  const key = useRouteParam("reports");
  const def = FILTERS[key] ?? { f: ["period"] };
  const yearStart = `${today().slice(0, 4)}-01-01`;
  const initial: Record<string, string> = def.f.includes("asAt") ? { to: today() } : { from: yearStart, to: today() };
  const [filters, setFilters] = useState<Record<string, string>>(initial);
  const [labels, setLabels] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<"csv" | "pdf" | null>(null);
  const institutions = useEnum("institution_type");
  const params_ = Object.fromEntries(Object.entries(filters).filter(([, v]) => v));
  const { data: r, error, isFetching } = useQuery({
    queryKey: ["reports", key, params_],
    queryFn: () => apiGet<{ data: Report }>(`/reports/${key}`, params_).then((x) => x.data),
    placeholderData: keepPreviousData,
  });
  const set = (k: string, v: string | null, label?: string) => {
    setFilters((f) => ({ ...f, [k]: v ?? "" }));
    if (label !== undefined) setLabels((l) => ({ ...l, [k]: label }));
  };
  const exportAs = async (kind: "csv" | "pdf") => {
    setBusy(kind);
    try {
      await openFile(`/reports/${key}/${kind}`, kind === "csv" ? { download: true, params: params_ } : { params: params_ });
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(null); }
  };

  const lookup = (k: string, type: string, label: string) => (
    <div className="min-w-48 space-y-1"><Label>{label}</Label>
      <LookupSelect type={type} value={filters[k] || null} selectedLabel={labels[k]} allowClear placeholder="All" onChange={(v, o) => set(k, v, o?.label ?? "")} /></div>
  );

  if (error) return <ErrorState error={error} />;
  return (
    <div>
      <PageHeader back="/reports" title={r?.title ?? "Report"} description={r ? `Generated ${datetime(r.generated_at)} · period ${r.filters.from ? date(r.filters.from) : "start"} – ${date(r.filters.to)}` : undefined}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => exportAs("csv")} loading={busy === "csv"} disabled={!r}><Download /> CSV</Button>
            <Button variant="outline" size="sm" onClick={() => exportAs("pdf")} loading={busy === "pdf"} disabled={!r}><FileText /> PDF</Button>
          </>
        } />
      <Card className="mb-4">
        <CardContent className="flex flex-wrap items-end gap-3 py-4">
          {def.f.includes("period") && (
            <>
              <div className="space-y-1"><Label htmlFor="from">From</Label><Input id="from" type="date" value={filters.from ?? ""} onChange={(e) => set("from", e.target.value)} /></div>
              <div className="space-y-1"><Label htmlFor="to">To</Label><Input id="to" type="date" value={filters.to ?? ""} onChange={(e) => set("to", e.target.value)} /></div>
            </>
          )}
          {def.f.includes("asAt") && <div className="space-y-1"><Label htmlFor="asat">As at</Label><Input id="asat" type="date" value={filters.to ?? ""} onChange={(e) => set("to", e.target.value)} /></div>}
          {def.f.includes("customer") && lookup("customer_id", "customers", "Customer")}
          {def.f.includes("supplier") && lookup("supplier_id", "suppliers", "Supplier")}
          {def.f.includes("salesperson") && lookup("salesperson_id", "salespeople", "Salesperson")}
          {def.f.includes("product") && lookup("product_id", "products", "Product")}
          {def.f.includes("institution") && (
            <div className="space-y-1"><Label htmlFor="inst">Institution type</Label>
              <NativeSelect id="inst" value={filters.institution_type ?? ""} onChange={(e) => set("institution_type", e.target.value)}>
                <option value="">All</option>{institutions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </NativeSelect></div>
          )}
          {def.f.includes("status") && def.status && <div className="space-y-1"><Label>Status</Label><StatusFilter source={def.status} value={filters.status ?? ""} onChange={(v) => set("status", v)} /></div>}
          <Button variant="ghost" size="sm" onClick={() => { setFilters(initial); setLabels({}); }}><RotateCcw /> Reset</Button>
        </CardContent>
      </Card>
      {!r ? <LoadingBlock rows={8} /> : (
        <div className={cn("space-y-4 transition-opacity", isFetching && "opacity-60")}>
          {r.summary.length > 0 && (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
              {r.summary.map((s) => (
                <div key={s.label} className="rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-sm">
                  <p className="text-xs text-slate-500">{s.label}</p>
                  <p className="mt-1 text-lg font-semibold tabular">{fmt(s.value, s.type)}</p>
                </div>
              ))}
            </div>
          )}
          <Card>
            <div className="max-h-[65vh] overflow-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-slate-50 text-xs text-slate-500">
                  <tr>{r.columns.map((c) => <th key={c.key} className={cn("whitespace-nowrap px-3 py-2 font-medium", ["money", "number", "percent"].includes(c.type) ? "text-right" : "text-left")}>{c.label}{c.type === "money" ? " (LKR)" : ""}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {r.rows.length === 0 && <tr><td colSpan={r.columns.length} className="px-3 py-10 text-center text-sm text-slate-500">No records match these filters.</td></tr>}
                  {r.rows.map((row, i) => (
                    <tr key={i} className="hover:bg-slate-50">
                      {r.columns.map((c) => <td key={c.key} className={cn("px-3 py-2", ["money", "number", "percent"].includes(c.type) && "text-right tabular", c.type === "money" && Number(row[c.key]) < 0 && "text-red-700")}>{fmt(row[c.key], c.type)}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          {r.definitions.length > 0 && (
            <div className="rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
              <p className="mb-1 font-medium text-slate-700">Definitions</p>
              <ul className="list-disc space-y-0.5 pl-4">{r.definitions.map((d) => <li key={d}>{d}</li>)}</ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
