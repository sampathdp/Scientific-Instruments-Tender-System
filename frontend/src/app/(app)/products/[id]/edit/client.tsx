"use client";

import { useQuery } from "@tanstack/react-query";

import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/data/page-header";
import { ErrorState, LoadingBlock } from "@/components/data/states";
import { ProductForm, type Product } from "@/components/masters/product-form";
import { apiGet } from "@/lib/api";
import type { One } from "@/lib/types";
import { useRouteParam } from "@/lib/route-param";

export default function EditProductPage() {
  const id = useRouteParam("products");
  const { data, error } = useQuery({ queryKey: ["products", id], queryFn: () => apiGet<One<Product>>(`/products/${id}`).then((r) => r.data) });
  if (error) return <ErrorState error={error} />;
  if (!data) return <LoadingBlock />;
  return (
    <>
      <PageHeader title={`Edit ${data.sku}`} back={`/products/${id}`} />
      <Card><CardContent className="py-5"><ProductForm product={data} /></CardContent></Card>
    </>
  );
}
