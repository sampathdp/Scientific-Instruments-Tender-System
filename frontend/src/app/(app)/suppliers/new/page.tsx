"use client";

import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/data/page-header";
import { RequirePermission } from "@/components/data/require-permission";
import { SupplierForm } from "@/components/masters/supplier-form";

export default function NewSupplierPage() {
  return (
    <RequirePermission permission="suppliers.manage">
      <PageHeader title="New supplier" back="/suppliers" />
      <Card><CardContent className="py-5"><SupplierForm /></CardContent></Card>
    </RequirePermission>
  );
}
