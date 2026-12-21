import { z } from "zod";

const num = (label: string, opts: { gt?: boolean; max?: number } = {}) =>
  z.string().trim()
    .refine((v) => v !== "" && !Number.isNaN(Number(v)), `${label}: enter a number.`)
    .refine((v) => (opts.gt ? Number(v) > 0 : Number(v) >= 0), opts.gt ? `${label} must be greater than 0.` : `${label} cannot be negative.`)
    .refine((v) => opts.max === undefined || Number(v) <= opts.max, `${label} must be at most ${opts.max}.`);

const baseLine = z.object({
  item_type: z.enum(["product", "service", "custom"]),
  product_id: z.string(),
  service_id: z.string(),
  label: z.string(),
  description: z.string().max(2000, "Description is too long."),
  quantity: num("Quantity", { gt: true }),
  unit_price: z.string().trim().refine((v) => v === "" || (!Number.isNaN(Number(v)) && Number(v) >= 0), "Unit price cannot be negative."),
  discount_percent: z.string().trim().refine((v) => v === "" || (!Number.isNaN(Number(v)) && Number(v) >= 0 && Number(v) <= 100), "0–100."),
  tax_rate_id: z.string(),
  tax_rate: z.string(),
  unit: z.string(),
  stock: z.string(),
});

type Base = z.infer<typeof baseLine>;

const checkItem = (l: Base, ctx: z.RefinementCtx, priceRequired = false) => {
  if (l.item_type === "product" && !l.product_id) ctx.addIssue({ code: "custom", path: ["product_id"], message: "Select a product." });
  if (l.item_type === "service" && !l.service_id) ctx.addIssue({ code: "custom", path: ["service_id"], message: "Select a service." });
  if (l.item_type === "custom" && !l.description.trim()) ctx.addIssue({ code: "custom", path: ["description"], message: "Enter a description." });
  if (priceRequired && l.item_type === "custom" && l.unit_price.trim() === "") ctx.addIssue({ code: "custom", path: ["unit_price"], message: "Enter a price." });
};

/** A sub-item: same fields as a line, no children of its own (one level only). */
export const subLineSchema = baseLine.superRefine(checkItem);

export const lineSchema = baseLine
  .extend({ pricing_mode: z.enum(["own", "itemized"]), children: z.array(subLineSchema) })
  .superRefine((l, ctx) => checkItem(l, ctx, !(l.pricing_mode === "itemized" && l.children.length > 0)));

export const docDiscount = z.string().trim().refine((v) => v === "" || (!Number.isNaN(Number(v)) && Number(v) >= 0 && Number(v) <= 100), "Enter 0–100.");
export const linesSchema = z.array(lineSchema).min(1, "Add at least one line.");
