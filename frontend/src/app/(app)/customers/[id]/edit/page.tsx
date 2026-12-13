"use client";

import { useQuery } from "@tanstack/react-query";
import { use } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/data/page-header";
import { ErrorState, LoadingBlock } from "@/components/data/states";
import { CustomerForm, type Customer } from "@/components/masters/customer-form";
import { apiGet } from "@/lib/api";
import type { One } from "@/lib/types";

export default function EditCustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data, error } = useQuery({ queryKey: ["customers", id], queryFn: () => apiGet<One<Customer>>(`/customers/${id}`).then((r) => r.data) });
  if (error) return <ErrorState error={error} />;
  if (!data) return <LoadingBlock />;
  return (
    <>
      <PageHeader title={`Edit ${data.name}`} back={`/customers/${id}`} />
      <Card><CardContent className="py-5"><CustomerForm customer={data} /></CardContent></Card>
    </>
  );
}
