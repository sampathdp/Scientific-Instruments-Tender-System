import { z } from "zod";

export const reqText = (label: string, max = 255) =>
  z.string({ error: `${label} is required.` }).trim().min(1, `${label} is required.`).max(max, `${label} is too long.`);

export const optText = (max = 5000) => z.string().trim().max(max, "Too long.").optional().nullable();

export const optEmail = z.union([z.literal(""), z.string().trim().email("Enter a valid email address.")]).optional().nullable();

const isNum = (v: unknown) => v === "" || v === null || v === undefined || (typeof v === "number" ? Number.isFinite(v) : !Number.isNaN(Number(v)));

export const optNumber = (min = 0, max?: number) =>
  z.union([z.string(), z.number()]).optional().nullable()
    .refine(isNum, "Enter a number.")
    .refine((v) => v === "" || v === null || v === undefined || Number(v) >= min, `Must be at least ${min}.`)
    .refine((v) => max === undefined || v === "" || v === null || v === undefined || Number(v) <= max, `Must be at most ${max}.`);

export const reqNumber = (label: string, min = 0, opts: { gt?: boolean; max?: number } = {}) =>
  z.union([z.string(), z.number()])
    .refine((v) => v !== "" && v !== null && v !== undefined, `${label} is required.`)
    .refine(isNum, "Enter a number.")
    .refine((v) => (opts.gt ? Number(v) > min : Number(v) >= min), opts.gt ? `${label} must be greater than ${min}.` : `${label} must be at least ${min}.`)
    .refine((v) => opts.max === undefined || Number(v) <= opts.max, `${label} must be at most ${opts.max}.`);

export const reqId = (label: string) => z.string({ error: `${label} is required.` }).min(1, `${label} is required.`);
export const optId = z.string().optional().nullable();
export const reqDate = (label: string) => z.string({ error: `${label} is required.` }).min(1, `${label} is required.`);
export const optDate = z.string().optional().nullable();
export const bool = z.boolean().optional();
