"use client";

import { useQuery } from "@tanstack/react-query";

import { PageHeader } from "@/components/data/page-header";
import { ErrorState, LoadingBlock } from "@/components/data/states";
import { QuotationForm } from "@/components/sales/quotation-form";
import { apiGet } from "@/lib/api";
import type { One, Quotation } from "@/lib/types";
import { useRouteParam } from "@/lib/route-param";

export default function EditQuotationPage() {
  const id = useRouteParam("quotations");
  const { data, error } = useQuery({ queryKey: ["quotations", id], queryFn: () => apiGet<One<Quotation>>(`/quotations/${id}`).then((r) => r.data) });
  if (error) return <ErrorState error={error} />;
  if (!data) return <LoadingBlock rows={6} />;
  if (!data.actions.edit) return <ErrorState error={new Error("Only draft quotations can be edited. Create a revision instead.")} />;
  return (
    <>
      <PageHeader title={`Edit ${data.display_number}`} back={`/quotations/${id}`} />
      <QuotationForm quotation={data} />
    </>
  );
}
