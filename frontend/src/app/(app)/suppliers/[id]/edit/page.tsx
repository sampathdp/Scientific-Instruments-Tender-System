"use client";

import { useQuery } from "@tanstack/react-query";
import { use } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/data/page-header";
import { ErrorState, LoadingBlock } from "@/components/data/states";
import { SupplierForm, type Supplier } from "@/components/masters/supplier-form";
import { apiGet } from "@/lib/api";
import type { One } from "@/lib/types";

export default function EditSupplierPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data, error } = useQuery({ queryKey: ["suppliers", id], queryFn: () => apiGet<One<Supplier>>(`/suppliers/${id}`).then((r) => r.data) });
  if (error) return <ErrorState error={error} />;
  if (!data) return <LoadingBlock />;
  return (
    <>
      <PageHeader title={`Edit ${data.name}`} back={`/suppliers/${id}`} />
      <Card><CardContent className="py-5"><SupplierForm supplier={data} /></CardContent></Card>
    </>
  );
}
