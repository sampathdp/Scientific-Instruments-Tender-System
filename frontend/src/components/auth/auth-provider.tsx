"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";
import { apiGet, apiPost, apiStatus } from "@/lib/api";
import type { Me, One } from "@/lib/types";
import type { Permission } from "@/lib/permissions";

interface AuthContextValue {
  user: Me | null;
  isLoading: boolean;
  /** UI hint only. The backend independently authorises every request. */
  can: (permission: Permission | Permission[]) => boolean;
  logout: () => Promise<void>;
  refresh: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const ME_KEY = ["auth", "me"] as const;

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const router = useRouter();
  const { data, isLoading, error } = useQuery({
    queryKey: ME_KEY,
    queryFn: () => apiGet<One<Me>>("/auth/me").then((r) => r.data),
    staleTime: 60_000,
    refetchInterval: 120_000,
  });

  const user = data ?? null;
  const can = useCallback(
    (permission: Permission | Permission[]) => {
      if (!user) return false;
      const list = Array.isArray(permission) ? permission : [permission];
      return list.some((p) => user.permissions.includes(p));
    },
    [user],
  );

  const logout = useCallback(async () => {
    try {
      await apiPost("/auth/logout");
    } finally {
      qc.clear();
      router.replace("/login");
    }
  }, [qc, router]);

  const value = useMemo<AuthContextValue>(
    () => ({ user, isLoading: isLoading && apiStatus(error) !== 401, can, logout, refresh: () => qc.invalidateQueries({ queryKey: ME_KEY }) }),
    [user, isLoading, error, can, logout, qc],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
