"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiErrorBody, apiPost, errorMessage } from "@/lib/api";
import { useEnum } from "@/lib/hooks";
import type { Option } from "@/lib/types";

const blank = { name: "", institution_type: "", contact_person: "", phone: "", email: "", city: "", billing_address: "" };

/** "+" button next to a customer picker; creates a customer and hands it back as a lookup option. Hidden without customers.manage. */
export function QuickAddCustomer({ onCreated }: { onCreated: (option: Option) => void }) {
  const { can } = useAuth();
  const qc = useQueryClient();
  const types = useEnum("institution_type");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState(blank);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (k: keyof typeof blank, v: string) => setF((p) => ({ ...p, [k]: v }));

  if (!can("customers.manage")) return null;

  const submit = async () => {
    const e: Record<string, string> = {};
    if (!f.name.trim()) e.name = "Name is required.";
    if (!f.institution_type) e.institution_type = "Select the institution type.";
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const body = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim() || null]));
      const res = await apiPost<{ data: { id: string; code: string; name: string; payment_terms_days?: number; delivery_address?: string | null } }>("/customers", body);
      await qc.invalidateQueries({ queryKey: ["lookup", "customers"] });
      toast.success(`Customer ${res.data.name} created.`);
      onCreated({
        value: res.data.id, label: res.data.name, hint: res.data.code,
        meta: { payment_terms_days: res.data.payment_terms_days, delivery_address: res.data.delivery_address },
      });
      setF(blank);
      setOpen(false);
    } catch (err) {
      setErrors(Object.fromEntries(Object.entries(apiErrorBody(err).errors ?? {}).map(([k, m]) => [k, m[0]])));
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button type="button" variant="outline" size="icon" onClick={() => setOpen(true)} aria-label="Add new customer" title="Add new customer">
        <Plus />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="Quick add customer" description="Saved to Customers and selected on this document.">
          <form className="grid grid-cols-1 gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="qc-name">Name <span className="text-red-600">*</span></Label>
              <Input id="qc-name" autoFocus value={f.name} onChange={(e) => set("name", e.target.value)} aria-invalid={!!errors.name} />
              {errors.name && <p className="text-xs text-red-600">{errors.name}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="qc-type">Institution type <span className="text-red-600">*</span></Label>
              <NativeSelect id="qc-type" value={f.institution_type} onChange={(e) => set("institution_type", e.target.value)} aria-invalid={!!errors.institution_type}>
                <option value="">Select…</option>
                {types.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </NativeSelect>
              {errors.institution_type && <p className="text-xs text-red-600">{errors.institution_type}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="qc-city">City</Label>
              <Input id="qc-city" value={f.city} onChange={(e) => set("city", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="qc-contact">Contact person</Label>
              <Input id="qc-contact" value={f.contact_person} onChange={(e) => set("contact_person", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="qc-phone">Phone</Label>
              <Input id="qc-phone" value={f.phone} onChange={(e) => set("phone", e.target.value)} aria-invalid={!!errors.phone} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="qc-email">Email</Label>
              <Input id="qc-email" type="email" value={f.email} onChange={(e) => set("email", e.target.value)} aria-invalid={!!errors.email} />
              {errors.email && <p className="text-xs text-red-600">{errors.email}</p>}
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="qc-addr">Billing address</Label>
              <Textarea id="qc-addr" rows={2} value={f.billing_address} onChange={(e) => set("billing_address", e.target.value)} />
            </div>
            <div className="mt-1 flex justify-end gap-2 sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" loading={busy}>Save and select</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
