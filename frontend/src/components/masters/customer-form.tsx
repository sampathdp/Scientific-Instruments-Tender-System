"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { z } from "zod";
import { EntityForm, type FieldDef } from "@/components/forms/entity-form";
import { bool, optEmail, optNumber, optText, reqText } from "@/components/forms/schemas";
import { apiPost, apiPut } from "@/lib/api";
import type { One } from "@/lib/types";

export interface Customer {
  id: string;
  code: string;
  name: string;
  institution_type: string;
  registration_no: string | null;
  contact_person: string | null;
  phone: string | null;
  email: string | null;
  billing_address: string | null;
  delivery_address: string | null;
  city: string | null;
  province: string | null;
  payment_terms_days: number | null;
  credit_limit: string | null;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  outstanding?: string | null;
}

const schema = z.object({
  name: reqText("Name"),
  institution_type: z.string().min(1, "Select the institution type."),
  code: optText(30),
  registration_no: optText(60),
  contact_person: optText(255),
  phone: optText(40),
  email: optEmail,
  billing_address: optText(1000),
  delivery_address: optText(1000),
  city: optText(80),
  province: optText(80),
  payment_terms_days: optNumber(0, 365),
  credit_limit: optNumber(0),
  notes: optText(5000),
  is_active: bool,
});

const fields: FieldDef[] = [
  { name: "name", label: "Institution name", required: true, span: 2 },
  { name: "institution_type", label: "Institution type", type: "enum", enumKey: "institution_type", required: true },
  { name: "code", label: "Customer code", placeholder: "Auto-generated if blank" },
  { name: "registration_no", label: "Registration no." },
  { name: "contact_person", label: "Main contact" },
  { name: "phone", label: "Phone" },
  { name: "email", label: "Email", type: "email" },
  { name: "city", label: "City" },
  { name: "province", label: "Province" },
  { name: "payment_terms_days", label: "Payment terms (days)", type: "number", min: "0", max: "365" },
  { name: "credit_limit", label: "Credit limit (LKR)", type: "number", min: "0" },
  { name: "billing_address", label: "Billing address", type: "textarea" },
  { name: "delivery_address", label: "Default delivery address", type: "textarea" },
  { name: "notes", label: "Notes", type: "textarea", span: 2 },
  { name: "is_active", label: "Status", type: "checkbox", placeholder: "Active customer" },
];

export function CustomerForm({ customer }: { customer?: Customer }) {
  const router = useRouter();
  const qc = useQueryClient();
  const defaults = useMemo(() => {
    const c = customer;
    return {
      name: c?.name ?? "", institution_type: c?.institution_type ?? "", code: c?.code ?? "", registration_no: c?.registration_no ?? "",
      contact_person: c?.contact_person ?? "", phone: c?.phone ?? "", email: c?.email ?? "", billing_address: c?.billing_address ?? "",
      delivery_address: c?.delivery_address ?? "", city: c?.city ?? "", province: c?.province ?? "",
      payment_terms_days: c?.payment_terms_days ?? 30, credit_limit: c?.credit_limit ?? "", notes: c?.notes ?? "", is_active: c?.is_active ?? true,
    };
  }, [customer]);
  return (
    <EntityForm
      fields={fields}
      schema={schema}
      defaultValues={defaults}
      cancelHref={customer ? `/customers/${customer.id}` : "/customers"}
      submitLabel={customer ? "Save changes" : "Create customer"}
      successMessage={customer ? "Customer updated." : "Customer created."}
      onSubmit={async (v) => {
        const r = customer ? await apiPut<One<Customer>>(`/customers/${customer.id}`, v) : await apiPost<One<Customer>>("/customers", v);
        await qc.invalidateQueries({ queryKey: ["customers"] });
        router.push(`/customers/${r.data.id}`);
      }}
    />
  );
}
