import { z } from "zod";

const num = (label: string, opts: { gt?: boolean; max?: number } = {}) =>
  z.string().trim()
    .refine((v) => v !== "" && !Number.isNaN(Number(v)), `${label}: enter a number.`)
    .refine((v) => (opts.gt ? Number(v) > 0 : Number(v) >= 0), opts.gt ? `${label} must be greater than 0.` : `${label} cannot be negative.`)
    .refine((v) => opts.max === undefined || Number(v) <= opts.max, `${label} must be at most ${opts.max}.`);

export const lineSchema = z
  .object({
    item_type: z.enum(["product", "service"]),
    product_id: z.string(),
    service_id: z.string(),
    label: z.string(),
    description: z.string().max(500, "Description is too long."),
    quantity: num("Quantity", { gt: true }),
    unit_price: z.string().trim().refine((v) => v === "" || (!Number.isNaN(Number(v)) && Number(v) >= 0), "Unit price cannot be negative."),
    discount_percent: z.string().trim().refine((v) => v === "" || (!Number.isNaN(Number(v)) && Number(v) >= 0 && Number(v) <= 100), "0–100."),
    tax_rate_id: z.string(),
    tax_rate: z.string(),
    unit: z.string(),
    stock: z.string(),
  })
  .superRefine((l, ctx) => {
    if (l.item_type === "product" && !l.product_id) ctx.addIssue({ code: "custom", path: ["product_id"], message: "Select a product." });
    if (l.item_type === "service" && !l.service_id) ctx.addIssue({ code: "custom", path: ["service_id"], message: "Select a service." });
  });

export const docDiscount = z.string().trim().refine((v) => v === "" || (!Number.isNaN(Number(v)) && Number(v) >= 0 && Number(v) <= 100), "Enter 0–100.");
export const linesSchema = z.array(lineSchema).min(1, "Add at least one line.");
