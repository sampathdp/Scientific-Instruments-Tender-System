"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { z } from "zod";
import { EntityForm, type FieldDef } from "@/components/forms/entity-form";
import { optDate, optNumber, optText, reqDate, reqId, reqText } from "@/components/forms/schemas";
import { apiPost, apiPut } from "@/lib/api";
import { colomboDateTime, inputDate, inputDateTime } from "@/lib/format";
import type { One } from "@/lib/types";

export interface Tender {
  id: string;
  number: string;
  reference_no: string;
  customer_id: string;
  title: string;
  description: string | null;
  submission_date: string | null;
  opening_date: string | null;
  deadline: string;
  estimated_value: string | null;
  bid_security_amount: string | null;
  salesperson_id: string | null;
  status: string;
  status_label: string;
  awarded_value: string | null;
  status_changed_at: string | null;
  outcome_notes: string | null;
  created_at: string;
  customer?: { id: string; name: string; code?: string };
  salesperson?: { id: string; name: string } | null;
  quotations?: { id: string; number: string; revision: number; quotation_date: string; total: string; status: string }[];
  purchase_orders?: { id: string; number: string; customer_po_number: string; po_date: string; total: string; status: string }[];
  allowed_transitions: { value: string; label: string }[];
}

const schema = z.object({
  reference_no: reqText("Tender reference", 100),
  customer_id: reqId("Customer"),
  title: reqText("Title"),
  description: optText(5000),
  deadline: reqDate("Closing deadline"),
  submission_date: optDate,
  opening_date: optDate,
  estimated_value: optNumber(0),
  bid_security_amount: optNumber(0),
  salesperson_id: z.string().optional().nullable(),
});

export function TenderForm({ tender }: { tender?: Tender }) {
  const router = useRouter();
  const qc = useQueryClient();
  const fields: FieldDef[] = [
    { name: "reference_no", label: "Customer tender reference", required: true, placeholder: "e.g. NHSL/PROC/2026/045" },
    { name: "customer_id", label: "Customer / institution", type: "lookup", lookup: "customers", required: true, selectedLabel: tender?.customer?.name },
    { name: "title", label: "Title", required: true, span: 2 },
    { name: "deadline", label: "Closing deadline (Colombo time)", type: "datetime", required: true },
    { name: "opening_date", label: "Bid opening (Colombo time)", type: "datetime" },
    { name: "submission_date", label: "Planned submission date", type: "date" },
    { name: "salesperson_id", label: "Responsible salesperson", type: "lookup", lookup: "salespeople", selectedLabel: tender?.salesperson?.name },
    { name: "estimated_value", label: "Estimated value (LKR)", type: "number", min: "0" },
    { name: "bid_security_amount", label: "Bid security (LKR)", type: "number", min: "0" },
    { name: "description", label: "Description / requirements", type: "textarea", span: 2 },
  ];
  const defaults = useMemo(
    () => ({
      reference_no: tender?.reference_no ?? "", customer_id: tender?.customer_id ?? "", title: tender?.title ?? "", description: tender?.description ?? "",
      deadline: inputDateTime(tender?.deadline), opening_date: inputDateTime(tender?.opening_date), submission_date: inputDate(tender?.submission_date),
      estimated_value: tender?.estimated_value ?? "", bid_security_amount: tender?.bid_security_amount ?? "", salesperson_id: tender?.salesperson_id ?? "",
    }),
    [tender],
  );

  return (
    <EntityForm
      fields={fields}
      schema={schema}
      defaultValues={defaults}
      cancelHref={tender ? `/tenders/${tender.id}` : "/tenders"}
      submitLabel={tender ? "Save changes" : "Create tender"}
      onSubmit={async (v) => {
        const payload = {
          ...v,
          deadline: colomboDateTime(String(v.deadline)),
          opening_date: v.opening_date ? colomboDateTime(String(v.opening_date)) : null,
        };
        const r = tender ? await apiPut<One<Tender>>(`/tenders/${tender.id}`, payload) : await apiPost<One<Tender>>("/tenders", payload);
        await qc.invalidateQueries({ queryKey: ["tenders"] });
        router.push(`/tenders/${r.data.id}`);
      }}
      successMessage={tender ? "Tender updated." : "Tender created."}
    />
  );
}
