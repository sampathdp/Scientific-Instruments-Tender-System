"use client";

import { Check, ChevronsUpDown, Loader2, Plus, X } from "lucide-react";
import { useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useDebounced, useLookup } from "@/lib/hooks";
import type { Option } from "@/lib/types";
import { cn } from "@/lib/utils";

interface Props {
  type: string;
  value: string | null | undefined;
  onChange: (value: string | null, option?: Option) => void;
  params?: Record<string, string | undefined>;
  placeholder?: string;
  /** Label for the current value when it may not be in the first page of options (edit forms). */
  selectedLabel?: string | null;
  disabled?: boolean;
  invalid?: boolean;
  allowClear?: boolean;
  compact?: boolean;
  id?: string;
  /** Shows a "create new" action under the list (e.g. quick-add a product). Receives the current search text. */
  onCreate?: (term: string) => void;
  createLabel?: string;
}

/** Searchable select backed by /api/v1/lookups/{type}. */
export function LookupSelect({ type, value, onChange, params = {}, placeholder = "Select…", selectedLabel, disabled, invalid, allowClear, compact, id, onCreate, createLabel }: Props) {
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const [picked, setPicked] = useState<Option | null>(null);
  const q = useDebounced(term.trim(), 250);
  const { data, isFetching } = useLookup(type, { ...params, q: q || undefined }, open || (!!value && !selectedLabel));

  const current = value ? (picked?.value === value ? picked : data?.find((o) => String(o.value) === String(value))) : undefined;
  const label = current?.label ?? (value ? selectedLabel : null);

  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (!o) setTerm(""); }}>
      <PopoverTrigger asChild disabled={disabled}>
        <button
          id={id}
          type="button"
          data-invalid={invalid || undefined}
          aria-haspopup="listbox"
          className={cn(
            "flex w-full items-center justify-between gap-2 rounded-md border border-slate-300 bg-white px-3 text-left text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 disabled:cursor-not-allowed disabled:bg-slate-50 data-[invalid=true]:border-red-500",
            compact ? "h-8 text-xs" : "h-9",
          )}
        >
          <span className={cn("truncate", !label && "text-slate-400")}>{label ?? placeholder}</span>
          <span className="flex items-center gap-1">
            {allowClear && value && (
              <span
                role="button"
                tabIndex={0}
                aria-label="Clear selection"
                onClick={(e) => { e.stopPropagation(); setPicked(null); onChange(null); }}
                onKeyDown={(e) => { if (e.key === "Enter") { e.stopPropagation(); setPicked(null); onChange(null); } }}
                className="rounded p-0.5 text-slate-400 hover:text-slate-700"
              >
                <X className="size-3.5" />
              </span>
            )}
            <ChevronsUpDown className="size-3.5 text-slate-400" />
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-64 p-0">
        <div className="border-b border-slate-100 p-2">
          <input
            autoFocus
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="Type to search…"
            className="h-8 w-full rounded border border-slate-200 px-2 text-sm focus:border-teal-500 focus:outline-none"
          />
        </div>
        <div role="listbox" className="max-h-64 overflow-y-auto p-1">
          {isFetching && !data && <div className="flex items-center gap-2 p-2 text-xs text-slate-500"><Loader2 className="size-3 animate-spin" /> Loading…</div>}
          {data?.length === 0 && <p className="p-2 text-xs text-slate-500">No matches.</p>}
          {data?.map((o) => {
            const selected = String(o.value) === String(value ?? "");
            return (
              <button
                key={o.value}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => { setPicked(o); onChange(String(o.value), o); setOpen(false); }}
                className={cn("flex w-full items-start gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-slate-100", selected && "bg-teal-50")}
              >
                <Check className={cn("mt-0.5 size-3.5 shrink-0 text-teal-700", !selected && "invisible")} />
                <span className="min-w-0">
                  <span className="block truncate text-slate-800">{o.label}</span>
                  {o.hint && <span className="block truncate text-xs text-slate-500">{o.hint}</span>}
                </span>
              </button>
            );
          })}
        </div>
        {onCreate && (
          <button
            type="button"
            onClick={() => { const t = term.trim(); setOpen(false); setTerm(""); onCreate(t); }}
            className="flex w-full items-center gap-2 border-t border-slate-100 px-3 py-2 text-left text-sm font-medium text-teal-700 hover:bg-teal-50"
          >
            <Plus className="size-3.5" /> {createLabel ?? "Create new"}{term.trim() ? ` “${term.trim()}”` : ""}
          </button>
        )}
      </PopoverContent>
    </Popover>
  );
}
