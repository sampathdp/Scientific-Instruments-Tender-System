"use client";

import { useQuery } from "@tanstack/react-query";
import { CalendarClock, Plus } from "lucide-react";
import Link from "next/link";
import { DataTable, type Column } from "@/components/data/data-table";
import { PageHeader } from "@/components/data/page-header";
import { ErrorState, LoadingBlock } from "@/components/data/states";
import { StatusBadge } from "@/components/data/status-badge";
import type { Tender } from "@/components/sales/tender-form";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/components/auth/auth-provider";
import { apiGet } from "@/lib/api";
import { datetime, money } from "@/lib/format";
import { cn } from "@/lib/utils";

const columns: Column<Tender>[] = [
  { key: "reference", header: "Reference", sortKey: "reference_no", cell: (t) => <div><p className="font-medium text-teal-800">{t.reference_no}</p><p className="text-xs text-slate-500">{t.number}</p></div> },
  { key: "title", header: "Title", cell: (t) => <span className="line-clamp-2">{t.title}</span> },
  { key: "customer", header: "Customer", cell: (t) => t.customer?.name },
  { key: "deadline", header: "Closing", sortKey: "deadline", cell: (t) => <Deadline value={t.deadline} status={t.status} /> },
  { key: "status", header: "Status", cell: (t) => <StatusBadge status={t.status} label={t.status_label} /> },
  { key: "value", header: "Est. value (LKR)", sortKey: "estimated_value", align: "right", cell: (t) => money(t.estimated_value) },
];

const OPEN = ["identified", "preparing", "submitted", "under_evaluation"];

function Deadline({ value, status }: { value: string; status: string }) {
  const days = Math.ceil((new Date(value).getTime() - Date.now()) / 86_400_000);
  const urgent = OPEN.slice(0, 2).includes(status) && days >= 0 && days <= 7;
  return (
    <span className={cn("whitespace-nowrap", urgent && "font-medium text-amber-700")}>
      {urgent && <CalendarClock className="mr-1 inline size-3.5" />}
      {datetime(value)}
    </span>
  );
}

interface PipelineColumn {
  status: string;
  label: string;
  total: number;
  tenders: { id: string; number: string; reference_no: string; title: string; customer: string; salesperson: string | null; deadline: string; estimated_value: string | null; awarded_value: string | null }[];
}

function Pipeline() {
  const { data, error } = useQuery({ queryKey: ["tenders", "pipeline"], queryFn: () => apiGet<{ data: PipelineColumn[] }>("/tenders/pipeline").then((r) => r.data) });
  if (error) return <ErrorState error={error} />;
  if (!data) return <LoadingBlock />;
  return (
    <div className="flex gap-3 overflow-x-auto pb-2">
      {data.map((col) => (
        <div key={col.status} className="w-72 shrink-0 rounded-lg border border-slate-200 bg-slate-50">
          <div className="flex items-center justify-between border-b border-slate-200 px-3 py-2">
            <StatusBadge status={col.status} label={col.label} />
            <span className="text-xs text-slate-500">{col.tenders.length} · LKR {money(col.total)}</span>
          </div>
          <div className="space-y-2 p-2">
            {col.tenders.length === 0 && <p className="px-1 py-4 text-center text-xs text-slate-400">None</p>}
            {col.tenders.map((t) => (
              <Link key={t.id} href={`/tenders/${t.id}`} className="block rounded-md border border-slate-200 bg-white p-2.5 shadow-sm hover:border-teal-300">
                <p className="text-xs font-medium text-teal-800">{t.reference_no}</p>
                <p className="line-clamp-2 text-sm text-slate-800">{t.title}</p>
                <p className="mt-1 text-xs text-slate-500">{t.customer}</p>
                <div className="mt-1.5 flex items-center justify-between text-xs">
                  <Deadline value={t.deadline} status={col.status} />
                  <span className="tabular text-slate-600">{money(t.awarded_value ?? t.estimated_value)}</span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function TendersPage() {
  const { can } = useAuth();
  return (
    <div>
      <PageHeader
        title="Tenders"
        description="Track tender opportunities from identification to award. All institutions and awards are fictional demo data."
        actions={can("tenders.manage") && <Button asChild><Link href="/tenders/new"><Plus /> New tender</Link></Button>}
      />
      <Tabs defaultValue="list">
        <TabsList>
          <TabsTrigger value="list">List</TabsTrigger>
          <TabsTrigger value="pipeline">Pipeline</TabsTrigger>
        </TabsList>
        <TabsContent value="list">
          <DataTable<Tender>
            endpoint="/tenders"
            queryKey="tenders"
            columns={columns}
            searchPlaceholder="Reference, title, customer…"
            rowHref={(t) => `/tenders/${t.id}`}
            defaultSort={{ key: "deadline", dir: "desc" }}
            filters={[
              { key: "status", label: "Status", kind: "enum", enumKey: "tender_status" },
              { key: "customer_id", label: "Customer", kind: "lookup", lookup: "customers" },
              { key: "deadline_from", label: "Closing from", kind: "date" },
              { key: "deadline_to", label: "to", kind: "date" },
            ]}
          />
        </TabsContent>
        <TabsContent value="pipeline"><Pipeline /></TabsContent>
      </Tabs>
    </div>
  );
}
