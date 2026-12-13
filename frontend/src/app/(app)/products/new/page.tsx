"use client";

import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/data/page-header";
import { RequirePermission } from "@/components/data/require-permission";
import { ProductForm } from "@/components/masters/product-form";

export default function NewProductPage() {
  return (
    <RequirePermission permission="products.manage">
      <PageHeader title="New product" back="/products" description="Opening stock is added through goods receipts or an inventory adjustment." />
      <Card><CardContent className="py-5"><ProductForm /></CardContent></Card>
    </RequirePermission>
  );
}
