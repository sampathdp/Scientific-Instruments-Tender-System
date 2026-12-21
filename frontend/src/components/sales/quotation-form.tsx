"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm, useWatch, type Control, type UseFormRegister, type UseFormSetValue } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { LineItemsEditor, emptyLine, linesFromExisting, linesPayload, type SalesFormBase } from "@/components/forms/line-items-editor";
import { LookupSelect } from "@/components/forms/lookup-select";
import { QuickAddCustomer } from "@/components/forms/quick-add-customer";
import { docDiscount, linesSchema } from "@/components/forms/sales-schemas";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiErrorBody, apiPost, apiPut, errorMessage } from "@/lib/api";
import { colomboDateTime, daysFromToday, inputDate, inputDateTime, today } from "@/lib/format";
import type { One, Quotation } from "@/lib/types";

const schema = z.object({
  customer_id: z.string().min(1, "Select a customer."),
  contact_id: z.string(),
  tender_id: z.string(),
  salesperson_id: z.string(),
  quotation_date: z.string().min(1, "Quotation date is required."),
  expiry_date: z.string(),
  submission_deadline: z.string(),
  discount_percent: docDiscount,
  make: z.string().max(150),
  availability: z.string().max(255),
  warranty: z.string().max(100),
  terms: z.string().max(5000),
  internal_notes: z.string().max(5000),
  items: linesSchema,
}).refine((v) => !v.expiry_date || v.expiry_date >= v.quotation_date, { path: ["expiry_date"], message: "Must be on or after the quotation date." });

type Values = z.infer<typeof schema>;

interface Props {
  quotation?: Quotation;
  initial?: { customer_id?: string; customer_label?: string; tender_id?: string; tender_label?: string };
}

export function QuotationForm({ quotation, initial }: Props) {
  const router = useRouter();
  const qc = useQueryClient();
  const { register, control, handleSubmit, setValue, setError, formState: { errors, isSubmitting } } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: quotation
      ? {
          customer_id: quotation.customer_id, contact_id: quotation.contact_id ?? "", tender_id: quotation.tender_id ?? "",
          salesperson_id: quotation.salesperson_id ?? "", quotation_date: inputDate(quotation.quotation_date), expiry_date: inputDate(quotation.expiry_date),
          submission_deadline: inputDateTime(quotation.submission_deadline), discount_percent: String(Number(quotation.discount_percent ?? 0)),
          make: quotation.make ?? "", availability: quotation.availability ?? "", warranty: quotation.warranty ?? "",
          terms: quotation.terms ?? "", internal_notes: quotation.internal_notes ?? "", items: linesFromExisting(quotation.items ?? []),
        }
      : {
          customer_id: initial?.customer_id ?? "", contact_id: "", tender_id: initial?.tender_id ?? "", salesperson_id: "",
          quotation_date: today(), expiry_date: daysFromToday(90), submission_deadline: "", discount_percent: "0", make: "", availability: "", warranty: "", terms: "", internal_notes: "",
          items: [emptyLine()],
        },
  });
  const customerId = useWatch({ control, name: "customer_id" });
  const [newCustomer, setNewCustomer] = useState<string | undefined>();

  const onSubmit = async (v: Values) => {
    const payload = {
      customer_id: v.customer_id, contact_id: v.contact_id || null, tender_id: v.tender_id || null, salesperson_id: v.salesperson_id || null,
      quotation_date: v.quotation_date, expiry_date: v.expiry_date || null, submission_deadline: v.submission_deadline ? colomboDateTime(v.submission_deadline) : null,
      discount_percent: v.discount_percent || "0", make: v.make || null, availability: v.availability || null, warranty: v.warranty || null, terms: v.terms || null, internal_notes: v.internal_notes || null, items: linesPayload(v.items),
    };
    try {
      const res = quotation
        ? await apiPut<One<Quotation>>(`/quotations/${quotation.id}`, payload)
        : await apiPost<One<Quotation>>("/quotations", payload);
      await qc.invalidateQueries({ queryKey: ["quotations"] });
      toast.success(quotation ? "Quotation updated." : `Quotation ${res.data.number} created.`);
      router.push(`/quotations/${res.data.id}`);
    } catch (e) {
      const body = apiErrorBody(e);
      Object.entries(body.errors ?? {}).forEach(([k, m]) => setError(k as keyof Values, { type: "server", message: m[0] }));
      toast.error(errorMessage(e));
    }
  };

  const err = (k: keyof Values) => errors[k]?.message as string | undefined;

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
      <Card>
        <CardHeader><CardTitle>Quotation details</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1.5">
            <Label>Customer <span className="text-red-600">*</span></Label>
            <Controller control={control} name="customer_id" render={({ field }) => (
              <div className="flex gap-2">
                <div className="min-w-0 flex-1">
                  <LookupSelect type="customers" value={field.value || null} selectedLabel={quotation?.customer?.name ?? initial?.customer_label ?? newCustomer}
                    onChange={(v) => { field.onChange(v ?? ""); setValue("contact_id", ""); setValue("tender_id", ""); }} invalid={!!err("customer_id")} placeholder="Select customer…" disabled={!!quotation} />
                </div>
                {!quotation && (
                  <QuickAddCustomer onCreated={(o) => { setNewCustomer(o.label); field.onChange(String(o.value)); setValue("contact_id", ""); setValue("tender_id", ""); }} />
                )}
              </div>
            )} />
            {err("customer_id") && <p className="text-xs text-red-600">{err("customer_id")}</p>}
          </div>
          <div className="space-y-1.5">
            <Label>Contact person</Label>
            <Controller control={control} name="contact_id" render={({ field }) => (
              <LookupSelect key={customerId} type="contacts" params={{ customer_id: customerId }} value={field.value || null} selectedLabel={quotation?.contact?.name}
                onChange={(v) => field.onChange(v ?? "")} disabled={!customerId} allowClear placeholder={customerId ? "Select contact…" : "Select a customer first"} />
            )} />
          </div>
          <div className="space-y-1.5">
            <Label>Tender (optional)</Label>
            <Controller control={control} name="tender_id" render={({ field }) => (
              <LookupSelect key={`t-${customerId}`} type="tenders" params={{ customer_id: customerId }} value={field.value || null}
                selectedLabel={quotation?.tender ? quotation.tender.reference_no : initial?.tender_label} onChange={(v) => field.onChange(v ?? "")}
                disabled={!customerId} allowClear placeholder="Not linked to a tender" />
            )} />
          </div>
          <div className="space-y-1.5">
            <Label>Salesperson</Label>
            <Controller control={control} name="salesperson_id" render={({ field }) => (
              <LookupSelect type="salespeople" value={field.value || null} selectedLabel={quotation?.salesperson?.name} onChange={(v) => field.onChange(v ?? "")} allowClear placeholder="Defaults to you" />
            )} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="quotation_date">Quotation date <span className="text-red-600">*</span></Label>
            <Input id="quotation_date" type="date" {...register("quotation_date")} aria-invalid={!!err("quotation_date")} />
            {err("quotation_date") && <p className="text-xs text-red-600">{err("quotation_date")}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="expiry_date">Valid until</Label>
            <Input id="expiry_date" type="date" {...register("expiry_date")} aria-invalid={!!err("expiry_date")} />
            {err("expiry_date") && <p className="text-xs text-red-600">{err("expiry_date")}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="submission_deadline">Submission deadline (Colombo time)</Label>
            <Input id="submission_deadline" type="datetime-local" {...register("submission_deadline")} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="discount_percent">Document discount %</Label>
            <Input id="discount_percent" inputMode="decimal" {...register("discount_percent")} aria-invalid={!!err("discount_percent")} />
            {err("discount_percent") && <p className="text-xs text-red-600">{err("discount_percent")}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="make">Make (printed)</Label>
            <Input id="make" {...register("make")} placeholder="e.g. Sykam GmbH / Germany" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="availability">Availability (printed)</Label>
            <Input id="availability" {...register("availability")} placeholder="e.g. Import and Supply (Within 08-12 weeks) - From the receipt of the purchase order" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="warranty">Warranty (printed)</Label>
            <Input id="warranty" {...register("warranty")} placeholder="e.g. 03 Years" />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Line items</CardTitle></CardHeader>
        <CardContent>
          <LineItemsEditor
            control={control as unknown as Control<SalesFormBase>}
            register={register as unknown as UseFormRegister<SalesFormBase>}
            setValue={setValue as unknown as UseFormSetValue<SalesFormBase>}
            errors={errors}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Terms and notes</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="terms">Terms and conditions</Label>
            <Textarea id="terms" rows={5} {...register("terms")} placeholder="Leave blank to use the company default terms." />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="internal_notes">Internal notes (not printed)</Label>
            <Textarea id="internal_notes" rows={5} {...register("internal_notes")} />
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end gap-2">
        <Button variant="outline" asChild><Link href={quotation ? `/quotations/${quotation.id}` : "/quotations"}>Cancel</Link></Button>
        <Button type="submit" loading={isSubmitting}>{quotation ? "Save changes" : "Create draft quotation"}</Button>
      </div>
    </form>
  );
}
