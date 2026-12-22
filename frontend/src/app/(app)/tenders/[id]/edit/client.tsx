"use client";

import { useQuery } from "@tanstack/react-query";

import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/data/page-header";
import { ErrorState, LoadingBlock } from "@/components/data/states";
import { TenderForm, type Tender } from "@/components/sales/tender-form";
import { apiGet } from "@/lib/api";
import type { One } from "@/lib/types";
import { useRouteParam } from "@/lib/route-param";

export default function EditTenderPage() {
  const id = useRouteParam("tenders");
  const { data, error } = useQuery({ queryKey: ["tenders", id], queryFn: () => apiGet<One<Tender>>(`/tenders/${id}`).then((r) => r.data) });
  if (error) return <ErrorState error={error} />;
  if (!data) return <LoadingBlock />;
  return (
    <>
      <PageHeader title={`Edit ${data.reference_no}`} back={`/tenders/${id}`} />
      <Card><CardContent className="py-5"><TenderForm tender={data} /></CardContent></Card>
    </>
  );
}
