"use client";

import { useQuery } from "@tanstack/react-query";
import { Loader2, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { apiGet } from "@/lib/api";
import { useDebounced } from "@/lib/hooks";

interface Hit {
  group: string;
  id: string;
  title: string;
  subtitle?: string | null;
  href: string;
}

export function GlobalSearch() {
  const router = useRouter();
  const [term, setTerm] = useState("");
  const [open, setOpen] = useState(false);
  const q = useDebounced(term.trim(), 250);
  const { data, isFetching } = useQuery({
    queryKey: ["search", q],
    queryFn: () => apiGet<{ data: Hit[] }>("/search", { q }).then((r) => r.data),
    enabled: q.length >= 2,
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        document.getElementById("global-search")?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const groups = useMemo(() => {
    const map = new Map<string, Hit[]>();
    for (const h of data ?? []) map.set(h.group, [...(map.get(h.group) ?? []), h]);
    return [...map.entries()];
  }, [data]);

  const go = (href: string) => {
    setOpen(false);
    setTerm("");
    router.push(href);
  };

  return (
    <Popover open={open && q.length >= 2} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <div className="relative w-full max-w-md">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
          <input
            id="global-search"
            value={term}
            onChange={(e) => { setTerm(e.target.value); setOpen(true); }}
            onFocus={() => setOpen(true)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && data?.[0]) go(data[0].href);
              if (e.key === "Escape") setOpen(false);
            }}
            placeholder="Search quotations, POs, invoices, customers…"
            aria-label="Global search"
            className="h-9 w-full rounded-md border border-slate-200 bg-slate-50 pl-8 pr-14 text-sm placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/30"
          />
          <kbd className="pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 rounded border border-slate-200 bg-white px-1.5 text-[10px] text-slate-400 sm:block">Ctrl K</kbd>
        </div>
      </PopoverAnchor>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-80 p-1" onOpenAutoFocus={(e) => e.preventDefault()}>
        {isFetching && !data ? (
          <div className="flex items-center gap-2 p-3 text-sm text-slate-500"><Loader2 className="size-4 animate-spin" /> Searching…</div>
        ) : groups.length === 0 ? (
          <p className="p-3 text-sm text-slate-500">No matches for “{q}”.</p>
        ) : (
          <div className="max-h-96 overflow-y-auto">
            {groups.map(([group, hits]) => (
              <div key={group} className="py-1">
                <p className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{group}</p>
                {hits.map((h) => (
                  <button key={`${group}-${h.id}`} type="button" onClick={() => go(h.href)} className="flex w-full flex-col rounded px-2.5 py-1.5 text-left hover:bg-slate-100">
                    <span className="text-sm text-slate-800">{h.title}</span>
                    {h.subtitle && <span className="text-xs text-slate-500">{h.subtitle}</span>}
                  </button>
                ))}
              </div>
            ))}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
