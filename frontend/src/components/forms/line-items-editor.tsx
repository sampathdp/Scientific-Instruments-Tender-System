"use client";

import { Plus, Trash2 } from "lucide-react";
import { Controller, useFieldArray, useWatch, type Control, type FieldErrors, type UseFormRegister, type UseFormSetValue } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/input";
import { useLookup } from "@/lib/hooks";
import { money, qty } from "@/lib/format";
import type { SalesLine } from "@/lib/types";
import { LookupSelect } from "./lookup-select";

export interface LineValue {
  item_type: "product" | "service";
  product_id: string;
  service_id: string;
  label: string;
  description: string;
  quantity: string;
  unit_price: string;
  discount_percent: string;
  tax_rate_id: string;
  tax_rate: string;
  unit: string;
  stock: string;
}

export interface SalesFormBase {
  discount_percent: string;
  items: LineValue[];
}

export const emptyLine = (): LineValue => ({
  item_type: "product", product_id: "", service_id: "", label: "", description: "", quantity: "1", unit_price: "", discount_percent: "0",
  tax_rate_id: "", tax_rate: "0", unit: "", stock: "",
});

export function lineFromExisting(l: SalesLine): LineValue {
  return {
    item_type: l.item_type, product_id: l.product_id ?? "", service_id: l.service_id ?? "", label: `${l.item_code ?? ""} ${l.description}`.trim(),
    description: l.description, quantity: String(Number(l.quantity)), unit_price: String(Number(l.unit_price)), discount_percent: String(Number(l.discount_percent)),
    tax_rate_id: l.tax_rate_id ?? "", tax_rate: String(Number(l.tax_rate)), unit: l.unit ?? "", stock: "",
  };
}

/** Shape sent to the API. Prices are suggestions only: the server snapshots catalogue data and recalculates every amount. */
export function linesPayload(items: LineValue[]) {
  return items.map((l) => ({
    item_type: l.item_type,
    product_id: l.item_type === "product" ? l.product_id : null,
    service_id: l.item_type === "service" ? l.service_id : null,
    description: l.description || null,
    quantity: l.quantity,
    unit_price: l.unit_price === "" ? null : l.unit_price,
    discount_percent: l.discount_percent || "0",
    tax_rate_id: l.tax_rate_id || null,
  }));
}

/** Preview only, mirroring the server rule (line discount, then document discount, then tax). */
function preview(l: LineValue, docDisc: number) {
  const r = (n: number) => Math.round(n * 100) / 100;
  const sub = r(Number(l.quantity || 0) * Number(l.unit_price || 0));
  const lineDisc = r((sub * Number(l.discount_percent || 0)) / 100);
  const docD = r(((sub - lineDisc) * docDisc) / 100);
  const taxable = sub - lineDisc - docD;
  const tax = r((taxable * Number(l.tax_rate || 0)) / 100);
  return { sub, disc: lineDisc + docD, tax, total: r(taxable + tax) };
}

interface Props {
  control: Control<SalesFormBase>;
  register: UseFormRegister<SalesFormBase>;
  setValue: UseFormSetValue<SalesFormBase>;
  errors: FieldErrors<SalesFormBase>;
}

export function LineItemsEditor({ control, register, setValue, errors }: Props) {
  const { fields, append, remove } = useFieldArray({ control, name: "items" });
  const items = useWatch({ control, name: "items" }) ?? [];
  const docDisc = Number(useWatch({ control, name: "discount_percent" }) || 0);
  const taxRates = useLookup("tax-rates").data ?? [];

  const rows = items.map((l) => preview(l, docDisc));
  const t = rows.reduce((a, r) => ({ sub: a.sub + r.sub, disc: a.disc + r.disc, tax: a.tax + r.tax, total: a.total + r.total }), { sub: 0, disc: 0, tax: 0, total: 0 });
  const itemErr = (i: number, k: keyof LineValue) => (errors.items?.[i]?.[k]?.message as string | undefined) ?? undefined;

  return (
    <div>
      <div className="overflow-x-auto rounded-md border border-slate-200">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500">
            <tr>
              <th className="w-28 px-2 py-2 text-left font-medium">Type</th>
              <th className="px-2 py-2 text-left font-medium">Item / description</th>
              <th className="w-24 px-2 py-2 text-right font-medium">Qty</th>
              <th className="w-36 px-2 py-2 text-right font-medium">Unit price</th>
              <th className="w-20 px-2 py-2 text-right font-medium">Disc %</th>
              <th className="w-36 px-2 py-2 text-left font-medium">Tax</th>
              <th className="w-32 px-2 py-2 text-right font-medium">Line total</th>
              <th className="w-10" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {fields.map((field, i) => {
              const line = items[i] ?? field;
              return (
                <tr key={field.id} className="align-top">
                  <td className="px-2 py-2">
                    <NativeSelect
                      {...register(`items.${i}.item_type`, {
                        onChange: () => { setValue(`items.${i}.product_id`, ""); setValue(`items.${i}.service_id`, ""); setValue(`items.${i}.label`, ""); },
                      })}
                      className="h-8 text-xs"
                      aria-label="Item type"
                    >
                      <option value="product">Product</option>
                      <option value="service">Service</option>
                    </NativeSelect>
                  </td>
                  <td className="space-y-1.5 px-2 py-2">
                    <Controller
                      control={control}
                      name={line.item_type === "service" ? `items.${i}.service_id` : `items.${i}.product_id`}
                      render={({ field: f }) => (
                        <LookupSelect
                          compact
                          type={line.item_type === "service" ? "services" : "products"}
                          value={f.value || null}
                          selectedLabel={line.label || null}
                          invalid={!!itemErr(i, "product_id") || !!itemErr(i, "service_id")}
                          placeholder={line.item_type === "service" ? "Select service…" : "Select product…"}
                          onChange={(v, o) => {
                            f.onChange(v ?? "");
                            if (o) {
                              const m = (o.meta ?? {}) as Record<string, unknown>;
                              setValue(`items.${i}.label`, `${o.hint ?? ""} ${o.label}`.trim());
                              setValue(`items.${i}.description`, o.label);
                              setValue(`items.${i}.unit_price`, String(Number(m.selling_price ?? 0)));
                              setValue(`items.${i}.tax_rate_id`, String(m.tax_rate_id ?? ""));
                              setValue(`items.${i}.tax_rate`, String(Number(m.tax_rate ?? 0)));
                              setValue(`items.${i}.unit`, String(m.unit ?? ""));
                              setValue(`items.${i}.stock`, m.stock !== undefined ? String(m.stock) : "");
                            }
                          }}
                        />
                      )}
                    />
                    <Input {...register(`items.${i}.description`)} placeholder="Description (optional override)" className="h-8 text-xs" aria-label="Description" />
                    {(itemErr(i, "product_id") || itemErr(i, "service_id")) && <p className="text-xs text-red-600">{itemErr(i, "product_id") ?? itemErr(i, "service_id")}</p>}
                    {line.item_type === "product" && line.stock !== "" && <p className="text-[11px] text-slate-500">In stock: {qty(line.stock)} {line.unit}</p>}
                  </td>
                  <td className="px-2 py-2">
                    <Input {...register(`items.${i}.quantity`)} inputMode="decimal" className="h-8 text-right text-xs" aria-label="Quantity" aria-invalid={!!itemErr(i, "quantity")} />
                    {itemErr(i, "quantity") && <p className="mt-1 text-xs text-red-600">{itemErr(i, "quantity")}</p>}
                  </td>
                  <td className="px-2 py-2">
                    <Input {...register(`items.${i}.unit_price`)} inputMode="decimal" className="h-8 text-right text-xs" aria-label="Unit price" aria-invalid={!!itemErr(i, "unit_price")} />
                    {itemErr(i, "unit_price") && <p className="mt-1 text-xs text-red-600">{itemErr(i, "unit_price")}</p>}
                  </td>
                  <td className="px-2 py-2">
                    <Input {...register(`items.${i}.discount_percent`)} inputMode="decimal" className="h-8 text-right text-xs" aria-label="Discount percent" aria-invalid={!!itemErr(i, "discount_percent")} />
                  </td>
                  <td className="px-2 py-2">
                    <NativeSelect
                      {...register(`items.${i}.tax_rate_id`, {
                        onChange: (e: React.ChangeEvent<HTMLSelectElement>) => {
                          const o = taxRates.find((t) => String(t.value) === e.target.value);
                          setValue(`items.${i}.tax_rate`, String(Number((o?.meta as { rate?: string } | undefined)?.rate ?? 0)));
                        },
                      })}
                      className="h-8 text-xs"
                      aria-label="Tax rate"
                    >
                      <option value="">Item default</option>
                      {taxRates.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                    </NativeSelect>
                  </td>
                  <td className="px-2 py-2 pt-3.5 text-right text-xs tabular text-slate-700">{money(rows[i]?.total)}</td>
                  <td className="px-1 py-2">
                    <Button type="button" variant="ghost" size="icon" onClick={() => remove(i)} disabled={fields.length <= 1} aria-label={`Remove line ${i + 1}`}>
                      <Trash2 className="text-slate-400" />
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {typeof errors.items?.message === "string" && <p className="mt-1 text-xs text-red-600">{errors.items.message}</p>}
      <div className="mt-3 flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <Button type="button" variant="outline" size="sm" onClick={() => append(emptyLine())}><Plus /> Add line</Button>
        <dl className="w-full max-w-xs space-y-1 text-sm">
          <div className="flex justify-between"><dt className="text-slate-500">Subtotal</dt><dd className="tabular">{money(t.sub)}</dd></div>
          <div className="flex justify-between"><dt className="text-slate-500">Discount</dt><dd className="tabular">− {money(t.disc)}</dd></div>
          <div className="flex justify-between"><dt className="text-slate-500">Tax</dt><dd className="tabular">{money(t.tax)}</dd></div>
          <div className="flex justify-between border-t border-slate-200 pt-1 font-semibold"><dt>Estimated total (LKR)</dt><dd className="tabular">{money(t.total)}</dd></div>
          <p className="pt-1 text-[11px] text-slate-500">Preview only. Final amounts are recalculated by the server when saved.</p>
        </dl>
      </div>
    </div>
  );
}
