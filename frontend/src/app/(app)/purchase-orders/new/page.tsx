"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm, useWatch, type Control, type UseFormRegister, type UseFormSetValue } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { PageHeader } from "@/components/data/page-header";
import { RequirePermission } from "@/components/data/require-permission";
import { LineItemsEditor, emptyLine, linesPayload, type SalesFormBase } from "@/components/forms/line-items-editor";
import { QuickAddCustomer } from "@/components/forms/quick-add-customer";
import { LookupSelect } from "@/components/forms/lookup-select";
import { docDiscount, linesSchema } from "@/components/forms/sales-schemas";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiErrorBody, apiPost, errorMessage } from "@/lib/api";
import { today } from "@/lib/format";
import type { One, PurchaseOrder } from "@/lib/types";

const schema = z.object({
  customer_id: z.string().min(1, "Select a customer."),
  customer_po_number: z.string().trim().min(1, "Customer PO number is required.").max(100),
  tender_id: z.string(),
  salesperson_id: z.string(),
  po_date: z.string().min(1, "PO date is required."),
  delivery_deadline: z.string(),
  payment_terms_days: z.string().refine((v) => v === "" || (Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) <= 365), "0–365 days."),
  delivery_address: z.string().max(1000),
  notes: z.string().max(5000),
  discount_percent: docDiscount,
  items: linesSchema,
});
type Values = z.infer<typeof schema>;

function DirectPoForm() {
  const router = useRouter();
  const qc = useQueryClient();
  const { register, control, handleSubmit, setValue, setError, formState: { errors, isSubmitting } } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      customer_id: "", customer_po_number: "", tender_id: "", salesperson_id: "", po_date: today(), delivery_deadline: "", payment_terms_days: "",
      delivery_address: "", notes: "", discount_percent: "0", items: [emptyLine()],
    },
  });
  const customerId = useWatch({ control, name: "customer_id" });
  const [newCustomer, setNewCustomer] = useState<string | undefined>();
  const pickCustomer = (v: string | null, meta: Record<string, unknown> | undefined, onChange: (v: string) => void) => {
    onChange(v ?? "");
    setValue("tender_id", "");
    const m = (meta ?? {}) as { payment_terms_days?: number; delivery_address?: string };
    if (m.payment_terms_days !== undefined) setValue("payment_terms_days", String(m.payment_terms_days));
    if (m.delivery_address) setValue("delivery_address", m.delivery_address);
  };
  const err = (k: keyof Values) => errors[k]?.message as string | undefined;

  const onSubmit = async (v: Values) => {
    try {
      const r = await apiPost<One<PurchaseOrder>>("/purchase-orders", {
        ...v, tender_id: v.tender_id || null, salesperson_id: v.salesperson_id || null, delivery_deadline: v.delivery_deadline || null,
        payment_terms_days: v.payment_terms_days || null, delivery_address: v.delivery_address || null, notes: v.notes || null, items: linesPayload(v.items),
      });
      await qc.invalidateQueries({ queryKey: ["purchase-orders"] });
      toast.success(`Purchase order ${r.data.number} created.`);
      router.push(`/purchase-orders/${r.data.id}`);
    } catch (e) {
      Object.entries(apiErrorBody(e).errors ?? {}).forEach(([k, m]) => setError(k as keyof Values, { message: m[0] }));
      toast.error(errorMessage(e));
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
      <Card>
        <CardHeader><CardTitle>Order details</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1.5">
            <Label>Customer <span className="text-red-600">*</span></Label>
            <Controller control={control} name="customer_id" render={({ field }) => (
              <div className="flex gap-2">
                <div className="min-w-0 flex-1">
                  <LookupSelect type="customers" value={field.value || null} selectedLabel={newCustomer} invalid={!!err("customer_id")} placeholder="Select customer…"
                    onChange={(v, o) => pickCustomer(v, o?.meta, field.onChange)} />
                </div>
                <QuickAddCustomer onCreated={(o) => { setNewCustomer(o.label); pickCustomer(String(o.value), o.meta, field.onChange); }} />
              </div>
            )} />
            {err("customer_id") && <p className="text-xs text-red-600">{err("customer_id")}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cpo">Customer PO number <span className="text-red-600">*</span></Label>
            <Input id="cpo" {...register("customer_po_number")} aria-invalid={!!err("customer_po_number")} />
            {err("customer_po_number") && <p className="text-xs text-red-600">{err("customer_po_number")}</p>}
          </div>
          <div className="space-y-1.5">
            <Label>Tender (optional)</Label>
            <Controller control={control} name="tender_id" render={({ field }) => (
              <LookupSelect key={customerId} type="tenders" params={{ customer_id: customerId }} value={field.value || null} onChange={(v) => field.onChange(v ?? "")} disabled={!customerId} allowClear placeholder="Not linked" />
            )} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="po_date">PO date <span className="text-red-600">*</span></Label>
            <Input id="po_date" type="date" {...register("po_date")} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="dd">Delivery deadline</Label>
            <Input id="dd" type="date" {...register("delivery_deadline")} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pt">Payment terms (days)</Label>
            <Input id="pt" inputMode="numeric" {...register("payment_terms_days")} aria-invalid={!!err("payment_terms_days")} />
            {err("payment_terms_days") && <p className="text-xs text-red-600">{err("payment_terms_days")}</p>}
          </div>
          <div className="space-y-1.5">
            <Label>Salesperson</Label>
            <Controller control={control} name="salesperson_id" render={({ field }) => (
              <LookupSelect type="salespeople" value={field.value || null} onChange={(v) => field.onChange(v ?? "")} allowClear placeholder="Defaults to you" />
            )} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="disc">Document discount %</Label>
            <Input id="disc" inputMode="decimal" {...register("discount_percent")} />
          </div>
          <div className="space-y-1.5 md:col-span-2 lg:col-span-1">
            <Label htmlFor="addr">Delivery address</Label>
            <Textarea id="addr" rows={3} {...register("delivery_address")} />
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Ordered items</CardTitle></CardHeader>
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
        <CardContent className="space-y-1.5 py-4">
          <Label htmlFor="notes">Notes</Label>
          <Textarea id="notes" {...register("notes")} />
        </CardContent>
      </Card>
      <div className="flex justify-end gap-2">
        <Button variant="outline" asChild><Link href="/purchase-orders">Cancel</Link></Button>
        <Button type="submit" loading={isSubmitting}>Create purchase order</Button>
      </div>
    </form>
  );
}

export default function NewPurchaseOrderPage() {
  return (
    <RequirePermission permission="purchase_orders.manage">
      <PageHeader title="Direct customer PO" back="/purchase-orders" description="For orders received without a quotation in the system. Orders from quotations are created with “Convert to customer PO”." />
      <DirectPoForm />
    </RequirePermission>
  );
}
