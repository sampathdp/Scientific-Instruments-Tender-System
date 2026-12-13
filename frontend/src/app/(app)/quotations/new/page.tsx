"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/data/page-header";
import { RequirePermission } from "@/components/data/require-permission";
import { QuotationForm } from "@/components/sales/quotation-form";

function NewQuotation() {
  const p = useSearchParams();
  return (
    <QuotationForm
      initial={{
        customer_id: p.get("customer_id") ?? undefined, customer_label: p.get("customer_label") ?? undefined,
        tender_id: p.get("tender_id") ?? undefined, tender_label: p.get("tender_label") ?? undefined,
      }}
    />
  );
}

export default function NewQuotationPage() {
  return (
    <RequirePermission permission="quotations.manage">
      <PageHeader title="New quotation" back="/quotations" description="Saved as a draft. Request approval when it is ready." />
      <Suspense><NewQuotation /></Suspense>
    </RequirePermission>
  );
}
