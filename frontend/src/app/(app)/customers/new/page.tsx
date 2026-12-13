"use client";

import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/data/page-header";
import { RequirePermission } from "@/components/data/require-permission";
import { CustomerForm } from "@/components/masters/customer-form";

export default function NewCustomerPage() {
  return (
    <RequirePermission permission="customers.manage">
      <PageHeader title="New customer" back="/customers" />
      <Card><CardContent className="py-5"><CustomerForm /></CardContent></Card>
    </RequirePermission>
  );
}
