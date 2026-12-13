"use client";

import {
  Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { money, moneyCompact } from "@/lib/format";

/**
 * Chart palette: validated reference categorical slots 1-3 (blue, orange, aqua) for the
 * three-series sales chart; single-series charts use slot 1 only. Text stays in text inks.
 */
export const SERIES = ["#257de0", "#f47230", "#00b894"] as const;
const AXIS = { fontSize: 11, fill: "#64748b" };
const GRID = "#e2e8f0";

function TooltipBox({ title, rows }: { title: string; rows: { name: string; value: string; color?: string }[] }) {
  return (
    <div className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-medium text-slate-800">{title}</p>
      {rows.map((r) => (
        <p key={r.name} className="flex items-center gap-2 text-slate-600">
          {r.color && <span className="size-2 rounded-full" style={{ background: r.color }} />}
          <span>{r.name}</span>
          <span className="ml-auto pl-3 font-medium tabular text-slate-900">{r.value}</span>
        </p>
      ))}
    </div>
  );
}

interface TipProps {
  active?: boolean;
  label?: string | number;
  payload?: readonly { name?: string | number; value?: unknown; color?: string; payload?: unknown }[];
}

export function SalesTrendChart({ data }: { data: { month: string; sales: number; cost: number; collected: number }[] }) {
  const names = { sales: "Invoiced sales", cost: "Cost of sales", collected: "Collected" } as const;
  return (
    <ResponsiveContainer width="100%" height={260}>
      <LineChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="month" tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} tickFormatter={(v: number) => moneyCompact(v)} width={52} />
        <Tooltip
          cursor={{ stroke: "#94a3b8", strokeDasharray: "3 3" }}
          content={({ active, payload, label }: TipProps) =>
            active && payload?.length ? (
              <TooltipBox title={String(label)} rows={payload.map((p) => ({ name: String(p.name), value: `LKR ${money(Number(p.value))}`, color: p.color }))} />
            ) : null
          }
        />
        <Legend iconType="plainline" wrapperStyle={{ fontSize: 12, color: "#334155" }} />
        {(["sales", "cost", "collected"] as const).map((k, i) => (
          <Line key={k} type="monotone" dataKey={k} name={names[k]} stroke={SERIES[i]} strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: "#fff" }} />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

export function ConversionChart({ data }: { data: { month: string; total: number; won: number; lost: number; rate: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <LineChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="month" tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} domain={[0, 100]} tickFormatter={(v: number) => `${v}%`} width={40} />
        <Tooltip
          cursor={{ stroke: "#94a3b8", strokeDasharray: "3 3" }}
          content={({ active, payload, label }: TipProps) => {
            const row = payload?.[0]?.payload as { total: number; won: number; lost: number; rate: number } | undefined;
            return active && row ? (
              <TooltipBox title={String(label)} rows={[
                { name: "Win rate", value: `${row.rate}%`, color: SERIES[0] },
                { name: "Quotations", value: String(row.total) },
                { name: "Won", value: String(row.won) },
                { name: "Lost", value: String(row.lost) },
              ]} />
            ) : null;
          }}
        />
        <Line type="monotone" dataKey="rate" name="Win rate" stroke={SERIES[0]} strokeWidth={2} dot={{ r: 3, fill: SERIES[0] }} activeDot={{ r: 5, strokeWidth: 2, stroke: "#fff" }} />
      </LineChart>
    </ResponsiveContainer>
  );
}

/** Single-series horizontal bars (categories on the y axis), thin marks with rounded data ends. */
export function HBarChart({ data, valueLabel, isMoney = false, height }: { data: { label: string; value: number }[]; valueLabel: string; isMoney?: boolean; height?: number }) {
  const h = height ?? Math.max(140, data.length * 34 + 30);
  return (
    <ResponsiveContainer width="100%" height={h}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, left: 4, bottom: 0 }} barCategoryGap={8}>
        <CartesianGrid stroke={GRID} horizontal={false} />
        <XAxis type="number" tick={AXIS} tickLine={false} axisLine={false} tickFormatter={(v: number) => (isMoney ? moneyCompact(v) : String(v))} allowDecimals={false} />
        <YAxis type="category" dataKey="label" tick={AXIS} tickLine={false} axisLine={false} width={130} />
        <Tooltip
          cursor={{ fill: "#f1f5f9" }}
          content={({ active, payload }: TipProps) => {
            const row = payload?.[0]?.payload as { label: string; value: number } | undefined;
            return active && row ? (
              <TooltipBox title={row.label} rows={[{ name: valueLabel, value: isMoney ? `LKR ${money(row.value)}` : String(row.value), color: SERIES[0] }]} />
            ) : null;
          }}
        />
        <Bar dataKey="value" name={valueLabel} fill={SERIES[0]} radius={[0, 4, 4, 0]} maxBarSize={18} />
      </BarChart>
    </ResponsiveContainer>
  );
}
