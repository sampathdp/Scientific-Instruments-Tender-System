import type { ReactNode } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/** Chart with an accessible table view of the same data. */
export function ChartCard({
  title, subtitle, children, table, className,
}: { title: string; subtitle?: string; children: ReactNode; table: { headers: string[]; rows: (string | number)[][] }; className?: string }) {
  return (
    <Card className={className}>
      <CardHeader>
        <div>
          <CardTitle>{title}</CardTitle>
          {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
        </div>
      </CardHeader>
      <CardContent className="pt-3">
        {children}
        <details className="mt-2 text-xs">
          <summary className="cursor-pointer text-slate-500 hover:text-slate-800">View as table</summary>
          <div className="mt-2 max-h-56 overflow-auto">
            <table className="w-full">
              <thead className="text-slate-500">
                <tr>{table.headers.map((h, i) => <th key={h} className={i ? "px-2 py-1 text-right font-medium" : "px-2 py-1 text-left font-medium"}>{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {table.rows.map((r, i) => (
                  <tr key={i}>{r.map((c, j) => <td key={j} className={j ? "px-2 py-1 text-right tabular" : "px-2 py-1"}>{c}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </CardContent>
    </Card>
  );
}
