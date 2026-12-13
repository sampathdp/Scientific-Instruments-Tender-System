import { AlertTriangle, Inbox, Loader2, Lock } from "lucide-react";
import type { ReactNode } from "react";
import { errorMessage, apiStatus } from "@/lib/api";
import { Skeleton } from "@/components/ui/skeleton";

export function LoadingBlock({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}
    </div>
  );
}

export function Spinner({ label = "Loading…" }: { label?: string }) {
  return <div className="flex items-center gap-2 p-6 text-sm text-slate-500"><Loader2 className="size-4 animate-spin" /> {label}</div>;
}

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
      <Inbox className="size-8 text-slate-300" />
      <p className="text-sm font-medium text-slate-700">{title}</p>
      {description && <p className="max-w-sm text-xs text-slate-500">{description}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ error }: { error: unknown }) {
  const forbidden = apiStatus(error) === 403;
  const Icon = forbidden ? Lock : AlertTriangle;
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-6 py-12 text-center">
      <Icon className={forbidden ? "size-8 text-slate-400" : "size-8 text-amber-500"} />
      <p className="text-sm font-medium text-slate-800">{forbidden ? "Access restricted" : "Could not load data"}</p>
      <p className="max-w-md text-xs text-slate-500">{errorMessage(error)}</p>
    </div>
  );
}
