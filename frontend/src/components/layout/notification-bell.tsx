"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { apiGet, apiPost } from "@/lib/api";
import { datetime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ME_KEY } from "@/components/auth/auth-provider";

export interface AppNotification {
  id: string;
  type: string;
  severity: "info" | "warning" | "danger" | "success";
  title: string;
  message: string;
  link: string | null;
  read_at: string | null;
  created_at: string;
}

export const severityDot: Record<string, string> = {
  info: "bg-sky-500", warning: "bg-amber-500", danger: "bg-red-500", success: "bg-emerald-500",
};

export function NotificationBell({ unread }: { unread: number }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const { data } = useQuery({
    queryKey: ["notifications", "latest"],
    queryFn: () => apiGet<{ data: AppNotification[]; meta: { unread: number } }>("/notifications", { per_page: 8 }),
    enabled: open,
  });
  const markAll = useMutation({
    mutationFn: () => apiPost("/notifications/read-all"),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["notifications"] });
      qc.invalidateQueries({ queryKey: ME_KEY });
    },
  });
  const markOne = (id: string) =>
    apiPost(`/notifications/${id}/read`).then(() => {
      qc.invalidateQueries({ queryKey: ["notifications"] });
      qc.invalidateQueries({ queryKey: ME_KEY });
    });

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className="relative rounded-md p-2 text-slate-600 hover:bg-slate-100" aria-label={`Notifications (${unread} unread)`}>
          <Bell className="size-5" />
          {unread > 0 && (
            <span className="absolute right-1 top-1 flex min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold leading-4 text-white">
              {unread > 99 ? "99+" : unread}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96 p-0">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
          <p className="text-sm font-semibold">Notifications</p>
          {unread > 0 && (
            <button type="button" className="text-xs font-medium text-teal-700 hover:underline" onClick={() => markAll.mutate()} disabled={markAll.isPending}>
              Mark all read
            </button>
          )}
        </div>
        <div className="max-h-96 overflow-y-auto">
          {(data?.data ?? []).length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-slate-500">You’re all caught up.</p>
          ) : (
            data?.data.map((n) => {
              const body = (
                <div className={cn("flex gap-3 border-b border-slate-50 px-4 py-2.5 hover:bg-slate-50", !n.read_at && "bg-teal-50/40")}>
                  <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", severityDot[n.severity] ?? "bg-slate-400")} />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-800">{n.title}</p>
                    <p className="text-xs text-slate-600">{n.message}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">{datetime(n.created_at)}</p>
                  </div>
                </div>
              );
              return n.link ? (
                <Link key={n.id} href={n.link} onClick={() => { setOpen(false); if (!n.read_at) void markOne(n.id); }}>{body}</Link>
              ) : (
                <div key={n.id}>{body}</div>
              );
            })
          )}
        </div>
        <Link href="/notifications" onClick={() => setOpen(false)} className="block border-t border-slate-100 px-4 py-2 text-center text-xs font-medium text-teal-700 hover:bg-slate-50">
          View all notifications
        </Link>
      </PopoverContent>
    </Popover>
  );
}
