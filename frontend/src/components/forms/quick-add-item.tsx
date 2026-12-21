"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiErrorBody, apiPost, errorMessage } from "@/lib/api";
import { useLookup } from "@/lib/hooks";
import type { Option } from "@/lib/types";
import { cn } from "@/lib/utils";

export type CatalogueKind = "product" | "service";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialKind?: CatalogueKind;
  /** Search text typed in the picker; used to prefill the name. */
  initialName?: string;
  /** Called with a lookup-shaped option so the line is filled exactly like a normal pick. */
  onCreated: (option: Option, kind: CatalogueKind) => void;
}

const UNITS = ["Nos", "Set", "Pair", "Box", "Kg", "m", "Hour", "Day", "Job"];
const blank = { code: "", name: "", selling_price: "", unit: "Nos", tax_rate_id: "", description: "" };
const autoCode = (kind: CatalogueKind) => `${kind === "product" ? "P" : "S"}-${Date.now().toString(36).toUpperCase()}`;

/** Create a product or service in the catalogue without leaving the quotation. Code is optional (auto-generated). */
export function QuickAddItem({ open, onOpenChange, initialKind = "product", initialName = "", onCreated }: Props) {
  const qc = useQueryClient();
  const taxRates = useLookup("tax-rates").data ?? [];
  const [kind, setKind] = useState<CatalogueKind>(initialKind);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [f, setF] = useState(blank);
  const set = (k: keyof typeof blank, v: string) => setF((p) => ({ ...p, [k]: v }));

  useEffect(() => {
    if (open) { setKind(initialKind); setF({ ...blank, name: initialName }); setErrors({}); }
  }, [open, initialKind, initialName]);

  const submit = async () => {
    const e: Record<string, string> = {};
    if (!f.name.trim()) e.name = "Name is required.";
    if (f.selling_price === "" || Number.isNaN(Number(f.selling_price)) || Number(f.selling_price) < 0) e.selling_price = "Enter a price (0 or more).";
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const code = f.code.trim() || autoCode(kind);
      const res = await apiPost<{ data: { id: string; name: string } }>(kind === "product" ? "/products" : "/services", {
        [kind === "product" ? "sku" : "code"]: code, name: f.name.trim(), selling_price: f.selling_price, unit: f.unit || "Nos",
        tax_rate_id: f.tax_rate_id || null, description: f.description.trim() || null,
      });
      const rate = taxRates.find((t) => String(t.value) === f.tax_rate_id);
      await qc.invalidateQueries({ queryKey: ["lookup", kind === "product" ? "products" : "services"] });
      toast.success(`${kind === "product" ? "Product" : "Service"} ${res.data.name} created.`);
      onCreated({
        value: res.data.id, label: res.data.name, hint: code,
        meta: {
          code, unit: f.unit || "Nos", selling_price: f.selling_price, tax_rate_id: f.tax_rate_id || null,
          tax_rate: (rate?.meta as { rate?: string } | undefined)?.rate ?? "0", ...(kind === "product" ? { stock: 0 } : {}),
        },
      }, kind);
      onOpenChange(false);
    } catch (err) {
      const body = apiErrorBody(err);
      setErrors(Object.fromEntries(Object.entries(body.errors ?? {}).map(([k, m]) => [k === "sku" ? "code" : k, m[0]])));
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Quick add to catalogue" description="Saved to Products & services and added to this quotation.">
        <div className="mb-3 inline-flex rounded-md border border-slate-300 p-0.5" role="tablist" aria-label="Item kind">
          {(["product", "service"] as const).map((k) => (
            <button
              key={k} type="button" role="tab" aria-selected={kind === k} onClick={() => setKind(k)}
              className={cn("rounded px-4 py-1 text-sm font-medium", kind === k ? "bg-teal-700 text-white" : "text-slate-600 hover:bg-slate-100")}
            >
              {k === "product" ? "Product" : "Service"}
            </button>
          ))}
        </div>
        <form className="grid grid-cols-1 gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="qa-name">Name <span className="text-red-600">*</span></Label>
            <Input id="qa-name" autoFocus value={f.name} onChange={(e) => set("name", e.target.value)} aria-invalid={!!errors.name} />
            {errors.name && <p className="text-xs text-red-600">{errors.name}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="qa-price">Selling price <span className="text-red-600">*</span></Label>
            <Input id="qa-price" inputMode="decimal" value={f.selling_price} onChange={(e) => set("selling_price", e.target.value)} aria-invalid={!!errors.selling_price} />
            {errors.selling_price && <p className="text-xs text-red-600">{errors.selling_price}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="qa-unit">Unit</Label>
            <NativeSelect id="qa-unit" value={f.unit} onChange={(e) => set("unit", e.target.value)}>
              {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
            </NativeSelect>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="qa-tax">Tax</Label>
            <NativeSelect id="qa-tax" value={f.tax_rate_id} onChange={(e) => set("tax_rate_id", e.target.value)}>
              <option value="">No tax</option>
              {taxRates.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </NativeSelect>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="qa-code">{kind === "product" ? "SKU" : "Code"} (optional)</Label>
            <Input id="qa-code" value={f.code} placeholder="Auto-generated" onChange={(e) => set("code", e.target.value)} aria-invalid={!!errors.code} />
            {errors.code && <p className="text-xs text-red-600">{errors.code}</p>}
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="qa-desc">Description (optional)</Label>
            <Textarea id="qa-desc" rows={3} value={f.description} onChange={(e) => set("description", e.target.value)} />
          </div>
          <div className="mt-1 flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" loading={busy}>Save and add</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
