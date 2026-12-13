"use client";

import { Lock } from "lucide-react";
import type { ReactNode } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import type { Permission } from "@/lib/permissions";

/** UI guard only: the backend enforces the same permission on every endpoint. */
export function RequirePermission({ permission, children }: { permission: Permission | Permission[]; children: ReactNode }) {
  const { can } = useAuth();
  if (!can(permission)) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-6 py-16 text-center">
        <Lock className="size-8 text-slate-300" />
        <p className="text-sm font-medium text-slate-800">You don’t have access to this page</p>
        <p className="text-xs text-slate-500">Ask an administrator if your role should include it.</p>
      </div>
    );
  }
  return <>{children}</>;
}
