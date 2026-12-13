"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { flexRender, getCoreRowModel, useReactTable, type ColumnDef, type SortingState } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/input";
import { LookupSelect } from "@/components/forms/lookup-select";
import { apiGet } from "@/lib/api";
import { useDebounced, useEnum, type EnumKey } from "@/lib/hooks";
import type { Option, Paginated } from "@/lib/types";
import { cn, compact } from "@/lib/utils";
import { EmptyState, ErrorState } from "./states";
import { Skeleton } from "@/components/ui/skeleton";

export interface Column<T> {
  key: string;
  header: string;
  /** Server-side sort column, when sortable. */
  sortKey?: string;
  align?: "left" | "right" | "center";
  className?: string;
  cell: (row: T) => ReactNode;
}

export type FilterDef =
  | { key: string; label: string; kind: "enum"; enumKey: EnumKey }
  | { key: string; label: string; kind: "options"; options: Option[] }
  | { key: string; label: string; kind: "lookup"; lookup: string }
  | { key: string; label: string; kind: "date" };

interface Props<T> {
  endpoint: string;
  queryKey: string;
  columns: Column<T>[];
  filters?: FilterDef[];
  searchPlaceholder?: string;
  rowHref?: (row: T) => string;
  defaultSort?: { key: string; dir: "asc" | "desc" };
  params?: Record<string, string | number | undefined>;
  toolbar?: ReactNode;
  emptyTitle?: string;
  emptyAction?: ReactNode;
  rowClassName?: (row: T) => string | undefined;
  searchable?: boolean;
  perPage?: number;
}

function EnumFilter({ def, value, onChange }: { def: Extract<FilterDef, { kind: "enum" }>; value: string; onChange: (v: string) => void }) {
  const options = useEnum(def.enumKey);
  return (
    <NativeSelect value={value} onChange={(e) => onChange(e.target.value)} className="h-8 w-auto min-w-36 text-xs" aria-label={def.label}>
      <option value="">{def.label}: All</option>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </NativeSelect>
  );
}

export function DataTable<T extends { id: string | number }>({
  endpoint, queryKey, columns, filters = [], searchPlaceholder = "Search…", rowHref, defaultSort, params = {}, toolbar,
  emptyTitle = "No records found", emptyAction, rowClassName, searchable = true, perPage = 15,
}: Props<T>) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [sorting, setSorting] = useState<SortingState>(defaultSort ? [{ id: defaultSort.key, desc: defaultSort.dir === "desc" }] : []);
  const term = useDebounced(search.trim(), 300);

  const sortCol = columns.find((c) => c.key === sorting[0]?.id);
  const query = compact({
    ...params,
    ...filterValues,
    search: term,
    page,
    per_page: perPage,
    sort: sortCol?.sortKey,
    direction: sortCol?.sortKey ? (sorting[0]?.desc ? "desc" : "asc") : undefined,
  });

  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: [queryKey, "list", endpoint, query],
    queryFn: () => apiGet<Paginated<T>>(endpoint, query),
    placeholderData: keepPreviousData,
  });

  const columnDefs = useMemo<ColumnDef<T>[]>(
    () => columns.map((c) => ({ id: c.key, header: c.header, enableSorting: !!c.sortKey, cell: ({ row }) => c.cell(row.original) })),
    [columns],
  );

  const table = useReactTable({
    data: data?.data ?? [],
    columns: columnDefs,
    getCoreRowModel: getCoreRowModel(),
    manualSorting: true,
    manualPagination: true,
    state: { sorting },
    onSortingChange: (u) => { setSorting(u); setPage(1); },
    getRowId: (row) => String(row.id),
  });

  const setFilter = (key: string, value: string) => {
    setFilterValues((f) => ({ ...f, [key]: value }));
    setPage(1);
  };
  const activeFilters = Object.values(filterValues).some(Boolean) || !!term;
  const meta = data?.meta;

  return (
    <div className="rounded-lg border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3">
        {searchable && (
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
            <Input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder={searchPlaceholder} className="h-8 pl-8 text-xs" aria-label="Search list" />
          </div>
        )}
        {filters.map((f) => {
          const v = filterValues[f.key] ?? "";
          if (f.kind === "enum") return <EnumFilter key={f.key} def={f} value={v} onChange={(x) => setFilter(f.key, x)} />;
          if (f.kind === "options") {
            return (
              <NativeSelect key={f.key} value={v} onChange={(e) => setFilter(f.key, e.target.value)} className="h-8 w-auto min-w-36 text-xs" aria-label={f.label}>
                <option value="">{f.label}: All</option>
                {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </NativeSelect>
            );
          }
          if (f.kind === "lookup") {
            return (
              <div key={f.key} className="w-56">
                <LookupSelect type={f.lookup} value={v || null} onChange={(x) => setFilter(f.key, x ?? "")} placeholder={`${f.label}: All`} allowClear compact />
              </div>
            );
          }
          return (
            <label key={f.key} className="flex items-center gap-1.5 text-xs text-slate-500">
              {f.label}
              <Input type="date" value={v} onChange={(e) => setFilter(f.key, e.target.value)} className="h-8 w-36 text-xs" />
            </label>
          );
        })}
        {activeFilters && (
          <Button variant="ghost" size="sm" onClick={() => { setFilterValues({}); setSearch(""); setPage(1); }}>
            <X /> Clear
          </Button>
        )}
        <div className="ml-auto flex items-center gap-2">{toolbar}</div>
      </div>

      {error ? (
        <div className="p-4"><ErrorState error={error} /></div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs font-medium text-slate-500">
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id}>
                  {hg.headers.map((h) => {
                    const col = columns.find((c) => c.key === h.column.id);
                    const sorted = h.column.getIsSorted();
                    return (
                      <th key={h.id} className={cn("whitespace-nowrap px-3 py-2.5 font-medium", col?.align === "right" && "text-right", col?.align === "center" && "text-center")}>
                        {h.column.getCanSort() ? (
                          <button type="button" onClick={h.column.getToggleSortingHandler()} className="inline-flex items-center gap-1 hover:text-slate-800">
                            {flexRender(h.column.columnDef.header, h.getContext())}
                            {sorted === "asc" ? <ArrowUp className="size-3" /> : sorted === "desc" ? <ArrowDown className="size-3" /> : null}
                          </button>
                        ) : (
                          flexRender(h.column.columnDef.header, h.getContext())
                        )}
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>
            <tbody className={cn("divide-y divide-slate-100", isFetching && !isLoading && "opacity-60")}>
              {isLoading
                ? Array.from({ length: 6 }).map((_, i) => (
                    <tr key={i}>{columns.map((c) => <td key={c.key} className="px-3 py-3"><Skeleton className="h-4 w-full" /></td>)}</tr>
                  ))
                : table.getRowModel().rows.map((row) => {
                    const href = rowHref?.(row.original);
                    return (
                      <tr
                        key={row.id}
                        className={cn(href && "cursor-pointer hover:bg-slate-50 focus-within:bg-slate-50", rowClassName?.(row.original))}
                        onClick={(e) => {
                          if (!href || (e.target as HTMLElement).closest("a,button,input,select")) return;
                          router.push(href);
                        }}
                        onKeyDown={(e) => { if (href && e.key === "Enter") router.push(href); }}
                        tabIndex={href ? 0 : undefined}
                      >
                        {row.getVisibleCells().map((cell) => {
                          const col = columns.find((c) => c.key === cell.column.id);
                          return (
                            <td key={cell.id} className={cn("px-3 py-2.5 align-middle text-slate-700", col?.align === "right" && "text-right tabular", col?.align === "center" && "text-center", col?.className)}>
                              {flexRender(cell.column.columnDef.cell, cell.getContext())}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
            </tbody>
          </table>
          {!isLoading && (data?.data.length ?? 0) === 0 && (
            <EmptyState title={emptyTitle} description={activeFilters ? "Try changing the search or filters." : undefined} action={emptyAction} />
          )}
        </div>
      )}

      {meta && meta.total > 0 && (
        <div className="flex items-center justify-between border-t border-slate-100 px-3 py-2 text-xs text-slate-500">
          <span>
            {meta.from ?? (meta.current_page - 1) * meta.per_page + 1}–{meta.to ?? Math.min(meta.current_page * meta.per_page, meta.total)} of {meta.total}
          </span>
          <div className="flex items-center gap-1">
            <Button variant="outline" size="sm" disabled={meta.current_page <= 1} onClick={() => setPage((p) => p - 1)} aria-label="Previous page"><ChevronLeft /></Button>
            <span className="px-2">Page {meta.current_page} of {meta.last_page}</span>
            <Button variant="outline" size="sm" disabled={meta.current_page >= meta.last_page} onClick={() => setPage((p) => p + 1)} aria-label="Next page"><ChevronRight /></Button>
          </div>
        </div>
      )}
    </div>
  );
}
