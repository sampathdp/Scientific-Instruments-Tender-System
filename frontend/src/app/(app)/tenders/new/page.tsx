"use client";

import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/data/page-header";
import { RequirePermission } from "@/components/data/require-permission";
import { TenderForm } from "@/components/sales/tender-form";

export default function NewTenderPage() {
  return (
    <RequirePermission permission="tenders.manage">
      <PageHeader title="New tender" back="/tenders" />
      <Card><CardContent className="py-5"><TenderForm /></CardContent></Card>
    </RequirePermission>
  );
}
