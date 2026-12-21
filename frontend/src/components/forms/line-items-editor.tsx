"use client";

import { CornerDownRight, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Controller, useFieldArray, useWatch, type Control, type FieldErrors, type UseFormRegister, type UseFormSetValue } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { useLookup } from "@/lib/hooks";
import { money, qty } from "@/lib/format";
import type { Option, SalesLine } from "@/lib/types";
import { cn } from "@/lib/utils";
import { LookupSelect } from "./lookup-select";
import { QuickAddItem, type CatalogueKind } from "./quick-add-item";

export type ItemType = "product" | "service" | "custom";
export type PricingMode = "own" | "itemized";

/** A priced line. Sub-items use the same shape and cannot have children of their own. */
export interface SubLineValue {
  item_type: ItemType;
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

export interface LineValue extends SubLineValue {
  /** own: this line carries the price and sub-items are included. itemized: each sub-item carries its own price. */
  pricing_mode: PricingMode;
  children: SubLineValue[];
}

export interface SalesFormBase {
  discount_percent: string;
  items: LineValue[];
}

export const emptySubLine = (): SubLineValue => ({
  item_type: "product", product_id: "", service_id: "", label: "", description: "", quantity: "1", unit_price: "", discount_percent: "0",
  tax_rate_id: "", tax_rate: "0", unit: "", stock: "",
});

export const emptyLine = (): LineValue => ({ ...emptySubLine(), pricing_mode: "own", children: [] });

function subFromExisting(l: SalesLine): SubLineValue {
  return {
    item_type: l.item_type, product_id: l.product_id ?? "", service_id: l.service_id ?? "",
    label: l.item_type === "custom" ? "" : `${l.item_code ?? ""} ${l.description}`.trim(),
    description: l.description, quantity: String(Number(l.quantity)), unit_price: String(Number(l.unit_price)), discount_percent: String(Number(l.discount_percent)),
    tax_rate_id: l.tax_rate_id ?? "", tax_rate: String(Number(l.tax_rate)), unit: l.unit ?? "", stock: "",
  };
}

/** Rebuild the editable tree from the flat, parent_id based lines returned by the API. */
export function linesFromExisting(items: SalesLine[]): LineValue[] {
  const kids = (id: string) => items.filter((c) => c.parent_id === id).map(subFromExisting);
  return items
    .filter((l) => !l.parent_id)
    .map((l) => ({ ...subFromExisting(l), pricing_mode: l.pricing_mode ?? "own", children: kids(l.id) }));
}

export const lineFromExisting = (l: SalesLine): LineValue => ({ ...subFromExisting(l), pricing_mode: l.pricing_mode ?? "own", children: [] });

function leafPayload(l: SubLineValue) {
  return {
    item_type: l.item_type,
    product_id: l.item_type === "product" ? l.product_id : null,
    service_id: l.item_type === "service" ? l.service_id : null,
    description: l.description || null,
    quantity: l.quantity,
    unit_price: l.unit_price === "" ? null : l.unit_price,
    discount_percent: l.discount_percent || "0",
    tax_rate_id: l.tax_rate_id || null,
    ...(l.item_type === "custom" ? { unit: l.unit || null } : {}),
  };
}

/** Shape sent to the API. Prices are suggestions only: the server snapshots catalogue data and recalculates every amount. */
export function linesPayload(items: LineValue[]) {
  return items.map((l) => ({
    ...leafPayload(l),
    ...(l.children?.length ? { pricing_mode: l.pricing_mode, children: l.children.map(leafPayload) } : {}),
  }));
}

type Calc = { sub: number; disc: number; tax: number; total: number };
const ZERO: Calc = { sub: 0, disc: 0, tax: 0, total: 0 };

/** Preview only, mirroring the server rule (line discount, then document discount, then tax). */
function preview(l: SubLineValue, docDisc: number): Calc {
  const r = (n: number) => Math.round(n * 100) / 100;
  const sub = r(Number(l.quantity || 0) * Number(l.unit_price || 0));
  const lineDisc = r((sub * Number(l.discount_percent || 0)) / 100);
  const docD = r(((sub - lineDisc) * docDisc) / 100);
  const taxable = sub - lineDisc - docD;
  const tax = r((taxable * Number(l.tax_rate || 0)) / 100);
  return { sub, disc: lineDisc + docD, tax, total: r(taxable + tax) };
}

const add = (a: Calc, b: Calc): Calc => ({ sub: a.sub + b.sub, disc: a.disc + b.disc, tax: a.tax + b.tax, total: a.total + b.total });

/** A main line's amounts: its own price, or the sum of its sub-items when they are priced separately. */
function lineCalc(l: LineValue, docDisc: number): { self: Calc; children: Calc[]; total: Calc } {
  const kids = l.children ?? [];
  if (kids.length && l.pricing_mode === "itemized") {
    const children = kids.map((c) => preview(c, docDisc));
    return { self: ZERO, children, total: children.reduce(add, ZERO) };
  }
  const self = preview(l, docDisc);
  return { self, children: kids.map(() => ZERO), total: self };
}

interface Props {
  control: Control<SalesFormBase>;
  register: UseFormRegister<SalesFormBase>;
  setValue: UseFormSetValue<SalesFormBase>;
  errors: FieldErrors<SalesFormBase>;
}

const errorAt = (errors: unknown, path: string): string | undefined => {
  const node = path.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], errors);
  return (node as { message?: string } | undefined)?.message;
};

export function LineItemsEditor({ control, register, setValue, errors }: Props) {
  const { fields, append, remove, replace } = useFieldArray({ control, name: "items" });
  const items = useWatch({ control, name: "items" }) ?? [];
  const docDisc = Number(useWatch({ control, name: "discount_percent" }) || 0);

  const calcs = items.map((l) => lineCalc(l, docDisc));
  const t = calcs.reduce((a, c) => add(a, c.total), ZERO);
  const [quick, setQuick] = useState(false);
  const addFromCatalogue = (o: Option, kind: CatalogueKind) => {
    const m = (o.meta ?? {}) as Record<string, unknown>;
    const first = items[0];
    const onlyBlank = items.length === 1 && first && !first.product_id && !first.service_id && !first.description?.trim();
    const line: LineValue = {
      ...emptyLine(), item_type: kind, product_id: kind === "product" ? String(o.value) : "", service_id: kind === "service" ? String(o.value) : "",
      label: `${o.hint ?? ""} ${o.label}`.trim(), description: o.label, unit_price: String(Number(m.selling_price ?? 0)),
      tax_rate_id: String(m.tax_rate_id ?? ""), tax_rate: String(Number(m.tax_rate ?? 0)), unit: String(m.unit ?? ""), stock: kind === "product" ? "0" : "",
    };
    if (onlyBlank) replace([line]); else append(line);
  };
  const addNextLine = () => append(emptyLine());

  return (
    <div>
      <div className="overflow-x-auto rounded-md border border-slate-200">
        <table className="w-full min-w-[960px] text-sm">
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
          {fields.map((field, i) => {
            // useWatch lags one render behind a freshly appended row, so fall back to the field value.
            const line = items[i] ?? (field as unknown as LineValue);
            return (
            <LineGroup
              key={field.id}
              index={i}
              line={line}
              calc={calcs[i] ?? lineCalc(line, docDisc)}
              control={control}
              register={register}
              setValue={setValue}
              errors={errors}
              canRemove={fields.length > 1}
              onRemove={() => remove(i)}
              isLast={i === fields.length - 1}
              onQuickAdd={addNextLine}
            />
            );
          })}
        </table>
      </div>
      {typeof errors.items?.message === "string" && <p className="mt-1 text-xs text-red-600">{errors.items.message}</p>}
      <div className="mt-3 flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" onClick={() => setQuick(true)}><Plus /> Quick add product / service</Button>
          <Button type="button" variant="outline" size="sm" onClick={() => append(emptyLine())}><Plus /> Add line</Button>
          <QuickAddItem open={quick} onOpenChange={setQuick} onCreated={addFromCatalogue} />
        </div>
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

interface GroupProps extends Props {
  index: number;
  line: LineValue;
  calc: { self: Calc; children: Calc[]; total: Calc };
  canRemove: boolean;
  onRemove: () => void;
  isLast: boolean;
  onQuickAdd: () => void;
}

/** One main line plus its sub-items, in its own tbody so the group stays together. */
function LineGroup({ index: i, line, calc, control, register, setValue, errors, canRemove, onRemove, isLast, onQuickAdd }: GroupProps) {
  const { fields, append, remove } = useFieldArray({ control, name: `items.${i}.children` as "items.0.children" });
  const kids = line.children ?? [];
  const hasKids = kids.length > 0;
  const itemized = hasKids && line.pricing_mode === "itemized";
  // New sub-items copy the type of the previous one, so a run of hand-typed items stays hand-typed.
  const addSub = () => {
    const last = kids[kids.length - 1];
    const base = emptySubLine();
    append({ ...base, ...(last?.item_type === "custom" ? { item_type: "custom" as const, unit: "Nos" } : {}) } as never, { focusName: `items.${i}.children.${kids.length}.description` as never });
  };

  return (
    <tbody className="divide-y divide-slate-100 border-t border-slate-200 first:border-t-0">
      <LineRow
        prefix={`items.${i}`}
        line={line}
        total={calc.total.total}
        state={itemized ? "heading" : "normal"}
        control={control} register={register} setValue={setValue} errors={errors}
        canRemove={canRemove} onRemove={onRemove} removeLabel={`Remove line ${i + 1}`}
        onPriceEnter={isLast && !hasKids ? onQuickAdd : undefined}
      />
      {fields.map((f, j) => (
        <LineRow
          key={f.id}
          prefix={`items.${i}.children.${j}`}
          line={(kids[j] ?? (f as unknown as SubLineValue)) as LineValue}
          total={calc.children[j]?.total ?? 0}
          state={itemized ? "normal" : "included"}
          child
          control={control} register={register} setValue={setValue} errors={errors}
          canRemove onRemove={() => remove(j)} removeLabel={`Remove sub-item ${j + 1} of line ${i + 1}`}
          onPriceEnter={() => addSub()}
        />
      ))}
      <tr className="bg-slate-50/60">
        <td />
        <td colSpan={6} className="px-2 py-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={addSub}>
              <CornerDownRight /> Add sub-item
            </Button>
            {hasKids && (
              <label className="flex items-center gap-2 text-xs text-slate-600">
                Pricing
                <NativeSelect {...register(`items.${i}.pricing_mode`)} className="h-8 w-56 text-xs" aria-label="Pricing mode">
                  <option value="own">Single price for the whole item</option>
                  <option value="itemized">Separate price for each sub-item</option>
                </NativeSelect>
              </label>
            )}
          </div>
        </td>
        <td />
      </tr>
    </tbody>
  );
}

interface RowProps extends Props {
  prefix: string;
  line: LineValue;
  total: number;
  /** normal: priced here. included: price is covered by the main item. heading: main item whose price is the sum of its sub-items. */
  state: "normal" | "included" | "heading";
  child?: boolean;
  canRemove: boolean;
  onRemove: () => void;
  removeLabel: string;
  /** Enter in the price box: add the next item instead of submitting the form. */
  onPriceEnter?: () => void;
}

function LineRow({ prefix, line, total, state, child, control, register, setValue, errors, canRemove, onRemove, removeLabel, onPriceEnter }: RowProps) {
  const taxRates = useLookup("tax-rates").data ?? [];
  const [quickAdd, setQuickAdd] = useState<string | null>(null);
  const name = (k: string) => `${prefix}.${k}` as never;
  const err = (k: string) => errorAt(errors, `${prefix}.${k}`);
  const set = (k: string, v: string) => setValue(name(k), v as never);
  const isService = line.item_type === "service";
  const isCustom = line.item_type === "custom";
  const priced = state === "normal";

  const fill = (o: Option) => {
    const m = (o.meta ?? {}) as Record<string, unknown>;
    set("label", `${o.hint ?? ""} ${o.label}`.trim());
    set("description", o.label);
    set("unit_price", String(Number(m.selling_price ?? 0)));
    set("tax_rate_id", String(m.tax_rate_id ?? ""));
    set("tax_rate", String(Number(m.tax_rate ?? 0)));
    set("unit", String(m.unit ?? ""));
    set("stock", m.stock !== undefined ? String(m.stock) : "");
  };

  const rows = Math.min(8, Math.max(2, (line.description ?? "").split("\n").length));
  const dim = "px-2 py-2 pt-3.5 text-right text-xs text-slate-400";

  return (
    <tr className={cn("align-top", child && "bg-slate-50/40")}>
      <td className={cn("px-2 py-2", child && "border-l-2 border-teal-200 pl-4")}>
        {child && <span className="mb-1 flex items-center gap-1 text-[11px] text-slate-500"><CornerDownRight className="size-3" /> Sub-item</span>}
        <NativeSelect
          {...register(name("item_type"), {
            onChange: () => { set("product_id", ""); set("service_id", ""); set("label", ""); },
          })}
          className="h-8 text-xs"
          aria-label="Item type"
        >
          <option value="product">Product</option>
          <option value="service">Service</option>
          <option value="custom">Custom</option>
        </NativeSelect>
      </td>
      <td className="space-y-1.5 px-2 py-2">
        {!isCustom && (
          <Controller
            control={control}
            name={name(isService ? "service_id" : "product_id")}
            render={({ field: f }) => (
              <LookupSelect
                compact
                type={isService ? "services" : "products"}
                value={(f.value as string) || null}
                selectedLabel={line.label || null}
                invalid={!!err("product_id") || !!err("service_id")}
                placeholder={isService ? "Select service…" : "Select product…"}
                onCreate={(term) => setQuickAdd(term)}
                createLabel={isService ? "Add new service" : "Add new product or service"}
                onChange={(v, o) => { f.onChange(v ?? ""); if (o) fill(o); }}
              />
            )}
          />
        )}
        {(err("product_id") || err("service_id")) && <p className="text-xs text-red-600">{err("product_id") ?? err("service_id")}</p>}
        <Textarea
          {...register(name("description"))}
          rows={rows}
          placeholder={isCustom ? "Describe the item or work…" : "Description (optional override). Press Enter for a new line."}
          className="min-h-[3.25rem] resize-y px-2 py-1.5 text-xs"
          aria-label="Description"
          aria-invalid={!!err("description")}
          onInput={(e) => { const el = e.currentTarget; el.style.height = "auto"; el.style.height = `${el.scrollHeight}px`; }}
        />
        {err("description") && <p className="text-xs text-red-600">{err("description")}</p>}
        {line.item_type === "product" && line.stock !== "" && <p className="text-[11px] text-slate-500">In stock: {qty(line.stock)} {line.unit}</p>}
        {!isCustom && (
          <QuickAddItem
            open={quickAdd !== null}
            onOpenChange={(o) => { if (!o) setQuickAdd(null); }}
            initialKind={isService ? "service" : "product"}
            initialName={quickAdd ?? ""}
            onCreated={(o, kind) => {
              set("item_type", kind);
              set(kind === "service" ? "service_id" : "product_id", String(o.value));
              set(kind === "service" ? "product_id" : "service_id", "");
              fill(o);
            }}
          />
        )}
      </td>
      <td className="px-2 py-2">
        <Input {...register(name("quantity"))} inputMode="decimal" className="h-8 text-right text-xs" aria-label="Quantity" aria-invalid={!!err("quantity")} />
        {err("quantity") && <p className="mt-1 text-xs text-red-600">{err("quantity")}</p>}
        {isCustom && <Input {...register(name("unit"))} placeholder="Unit" className="mt-1.5 h-8 text-right text-xs" aria-label="Unit" />}
      </td>
      {priced ? (
        <>
          <td className="px-2 py-2">
            <Input {...register(name("unit_price"))} inputMode="decimal" className="h-8 text-right text-xs" aria-label="Unit price" aria-invalid={!!err("unit_price")}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); onPriceEnter?.(); } }} />
            {err("unit_price") && <p className="mt-1 text-xs text-red-600">{err("unit_price")}</p>}
          </td>
          <td className="px-2 py-2">
            <Input {...register(name("discount_percent"))} inputMode="decimal" className="h-8 text-right text-xs" aria-label="Discount percent" aria-invalid={!!err("discount_percent")} />
          </td>
          <td className="px-2 py-2">
            <NativeSelect
              {...register(name("tax_rate_id"), {
                onChange: (e: React.ChangeEvent<HTMLSelectElement>) => {
                  const o = taxRates.find((t) => String(t.value) === e.target.value);
                  set("tax_rate", String(Number((o?.meta as { rate?: string } | undefined)?.rate ?? 0)));
                },
              })}
              className="h-8 text-xs"
              aria-label="Tax rate"
            >
              <option value="">{isCustom ? "No tax" : "Item default"}</option>
              {taxRates.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </NativeSelect>
          </td>
        </>
      ) : (
        <>
          <td className={cn(dim, "italic")}>{state === "included" ? "Price included" : "Sum of sub-items"}</td>
          <td className={dim}>—</td>
          <td className={cn(dim, "text-left")}>—</td>
        </>
      )}
      <td className="px-2 py-2 pt-3.5 text-right text-xs tabular text-slate-700">{state === "included" ? <span className="text-slate-400">Included</span> : money(total)}</td>
      <td className="px-1 py-2">
        <Button type="button" variant="ghost" size="icon" onClick={onRemove} disabled={!canRemove} aria-label={removeLabel}>
          <Trash2 className="text-slate-400" />
        </Button>
      </td>
    </tr>
  );
}
