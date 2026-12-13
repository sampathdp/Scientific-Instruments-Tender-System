"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { z } from "zod";
import { EntityForm, type FieldDef } from "@/components/forms/entity-form";
import { bool, optEmail, optNumber, optText, reqText } from "@/components/forms/schemas";
import { apiPost, apiPut } from "@/lib/api";
import type { One } from "@/lib/types";

export interface Supplier {
  id: string;
  code: string;
  name: string;
  registration_no: string | null;
  contact_person: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  country: string | null;
  bank_name: string | null;
  bank_branch: string | null;
  bank_account_name: string | null;
  bank_account_no: string | null;
  payment_terms_days: number | null;
  notes: string | null;
  is_active: boolean;
  purchased?: string | null;
  outstanding?: string | null;
}

const schema = z.object({
  name: reqText("Name"), code: optText(30), registration_no: optText(60), contact_person: optText(255), phone: optText(40), email: optEmail,
  address: optText(1000), country: optText(80), bank_name: optText(255), bank_branch: optText(255), bank_account_name: optText(255),
  bank_account_no: optText(60), payment_terms_days: optNumber(0, 365), notes: optText(5000), is_active: bool,
});

const fields: FieldDef[] = [
  { name: "name", label: "Supplier name", required: true, span: 2 },
  { name: "code", label: "Supplier code", placeholder: "Auto-generated if blank" },
  { name: "registration_no", label: "Registration no." },
  { name: "contact_person", label: "Contact person" },
  { name: "phone", label: "Phone" },
  { name: "email", label: "Email", type: "email" },
  { name: "country", label: "Country" },
  { name: "payment_terms_days", label: "Payment terms (days)", type: "number", min: "0", max: "365" },
  { name: "address", label: "Address", type: "textarea" },
  { name: "bank_name", label: "Bank" },
  { name: "bank_branch", label: "Branch" },
  { name: "bank_account_name", label: "Account name" },
  { name: "bank_account_no", label: "Account number" },
  { name: "notes", label: "Notes", type: "textarea", span: 2 },
  { name: "is_active", label: "Status", type: "checkbox", placeholder: "Active supplier" },
];

export function SupplierForm({ supplier }: { supplier?: Supplier }) {
  const router = useRouter();
  const qc = useQueryClient();
  const defaults = useMemo(() => {
    const s = supplier;
    const keys = ["name", "code", "registration_no", "contact_person", "phone", "email", "address", "country", "bank_name", "bank_branch", "bank_account_name", "bank_account_no", "notes"] as const;
    return { ...Object.fromEntries(keys.map((k) => [k, s?.[k] ?? ""])), payment_terms_days: s?.payment_terms_days ?? 30, is_active: s?.is_active ?? true };
  }, [supplier]);
  return (
    <EntityForm
      fields={fields} schema={schema} defaultValues={defaults}
      cancelHref={supplier ? `/suppliers/${supplier.id}` : "/suppliers"}
      submitLabel={supplier ? "Save changes" : "Create supplier"}
      successMessage={supplier ? "Supplier updated." : "Supplier created."}
      onSubmit={async (v) => {
        const r = supplier ? await apiPut<One<Supplier>>(`/suppliers/${supplier.id}`, v) : await apiPost<One<Supplier>>("/suppliers", v);
        await qc.invalidateQueries({ queryKey: ["suppliers"] });
        router.push(`/suppliers/${r.data.id}`);
      }}
    />
  );
}
