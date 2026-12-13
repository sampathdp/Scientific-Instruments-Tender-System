"use client";

import { useQuery } from "@tanstack/react-query";
import { use } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/data/page-header";
import { ErrorState, LoadingBlock } from "@/components/data/states";
import { ProductForm, type Product } from "@/components/masters/product-form";
import { apiGet } from "@/lib/api";
import type { One } from "@/lib/types";

export default function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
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
