"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { apiGet } from "@/lib/api";
import type { Option } from "@/lib/types";

export function useDebounced<T>(value: T, delay = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return v;
}

export type EnumKey =
  | "quotation_status" | "tender_status" | "purchase_order_status" | "delivery_status"
  | "invoice_status" | "supplier_po_status" | "payment_method" | "institution_type";

export function useEnums() {
  return useQuery({
    queryKey: ["lookups", "enums"],
    queryFn: () => apiGet<{ data: Record<EnumKey, Option[]> }>("/lookups/enums").then((r) => r.data),
    staleTime: Infinity,
  });
}

export function useEnum(key: EnumKey): Option[] {
  return useEnums().data?.[key] ?? [];
}

export function useLookup(type: string, params: Record<string, string | undefined> = {}, enabled = true) {
  return useQuery({
    queryKey: ["lookup", type, params],
    queryFn: () => apiGet<{ data: Option[] }>(`/lookups/${type}`, params).then((r) => r.data),
    enabled,
    staleTime: 60_000,
  });
}

/** Invalidate one or more query-key prefixes after a mutation. */
export function useInvalidate() {
  const qc = useQueryClient();
  return useCallback(
    (...keys: string[]) => Promise.all(keys.map((k) => qc.invalidateQueries({ queryKey: [k] }))).then(() => undefined),
    [qc],
  );
}
