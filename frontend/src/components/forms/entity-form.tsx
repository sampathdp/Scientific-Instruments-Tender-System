"use client";

import { Controller, useForm, type FieldError, type FieldErrors, type FieldValues, type Resolver } from "react-hook-form";
import Link from "next/link";
import { useEffect, type ReactNode } from "react";
import { toast } from "sonner";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiErrorBody, errorMessage } from "@/lib/api";
import { useEnum, type EnumKey } from "@/lib/hooks";
import type { Option } from "@/lib/types";
import { cn } from "@/lib/utils";
import { LookupSelect } from "./lookup-select";

export type FieldType = "text" | "email" | "password" | "number" | "date" | "datetime" | "textarea" | "select" | "enum" | "lookup" | "checkbox";

export interface FieldDef {
  name: string;
  label: string;
  type?: FieldType;
  options?: Option[];
  enumKey?: EnumKey;
  lookup?: string;
  lookupParams?: Record<string, string | undefined>;
  selectedLabel?: string | null;
  placeholder?: string;
  required?: boolean;
  span?: 1 | 2 | 3;
  help?: string;
  step?: string;
  min?: string;
  max?: string;
  disabled?: boolean;
}

/** Validate with Zod and report errors by dotted field path. */
export function zodResolverFlat(schema: z.ZodType): Resolver<FieldValues> {
  return async (values) => {
    const r = await schema.safeParseAsync(values);
    if (r.success) return { values: r.data as FieldValues, errors: {} };
    const errors: Record<string, FieldError> = {};
    for (const issue of r.error.issues) {
      const key = issue.path.join(".");
      if (!errors[key]) errors[key] = { type: issue.code, message: issue.message };
    }
    return { values: {}, errors: errors as FieldErrors };
  };
}

/** Empty strings become null so optional fields are cleared on the server. */
export function nullifyEmpty(values: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v === "" ? null : v]));
}

function EnumOptions({ enumKey }: { enumKey: EnumKey }) {
  const options = useEnum(enumKey);
  return <>{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</>;
}

interface EntityFormProps {
  fields: FieldDef[];
  schema: z.ZodType;
  defaultValues: Record<string, unknown>;
  onSubmit: (values: Record<string, unknown>) => Promise<unknown>;
  submitLabel?: string;
  cancelHref?: string;
  onCancel?: () => void;
  columns?: 1 | 2 | 3;
  footer?: ReactNode;
  successMessage?: string;
}

export function EntityForm({ fields, schema, defaultValues, onSubmit, submitLabel = "Save", cancelHref, onCancel, columns = 2, footer, successMessage }: EntityFormProps) {
  const form = useForm<FieldValues>({ resolver: zodResolverFlat(schema), defaultValues });
  const { register, control, handleSubmit, setError, reset, formState: { errors, isSubmitting } } = form;

  useEffect(() => { reset(defaultValues); }, [defaultValues, reset]);

  const submit = async (values: FieldValues) => {
    try {
      await onSubmit(nullifyEmpty(values));
      if (successMessage) toast.success(successMessage);
    } catch (e) {
      const body = apiErrorBody(e);
      let mapped = false;
      for (const [key, messages] of Object.entries(body.errors ?? {})) {
        if (fields.some((f) => f.name === key)) {
          setError(key, { type: "server", message: messages[0] });
          mapped = true;
        }
      }
      toast.error(mapped ? "Please correct the highlighted fields." : errorMessage(e));
    }
  };

  const errorFor = (name: string) => (errors[name]?.message as string | undefined) ?? undefined;

  return (
    <form onSubmit={handleSubmit(submit)} noValidate>
      <div className={cn("grid grid-cols-1 gap-4", columns >= 2 && "md:grid-cols-2", columns === 3 && "lg:grid-cols-3")}>
        {fields.map((f) => {
          const err = errorFor(f.name);
          const id = `f-${f.name}`;
          const type = f.type ?? "text";
          const span = f.span === 3 ? "md:col-span-2 lg:col-span-3" : f.span === 2 ? "md:col-span-2" : "";
          let control_: ReactNode;
          if (type === "textarea") {
            control_ = <Textarea id={id} aria-invalid={!!err} placeholder={f.placeholder} disabled={f.disabled} {...register(f.name)} />;
          } else if (type === "select" || type === "enum") {
            control_ = (
              <NativeSelect id={id} aria-invalid={!!err} disabled={f.disabled} {...register(f.name)}>
                <option value="">{f.placeholder ?? "Select…"}</option>
                {type === "enum" && f.enumKey ? <EnumOptions enumKey={f.enumKey} /> : f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </NativeSelect>
            );
          } else if (type === "lookup") {
            control_ = (
              <Controller
                control={control}
                name={f.name}
                render={({ field }) => (
                  <LookupSelect
                    id={id}
                    type={f.lookup ?? ""}
                    value={(field.value as string | null) ?? null}
                    onChange={(v) => field.onChange(v ?? "")}
                    params={f.lookupParams}
                    selectedLabel={f.selectedLabel}
                    placeholder={f.placeholder}
                    invalid={!!err}
                    disabled={f.disabled}
                    allowClear={!f.required}
                  />
                )}
              />
            );
          } else if (type === "checkbox") {
            control_ = (
              <Controller
                control={control}
                name={f.name}
                render={({ field }) => (
                  <div className="flex h-9 items-center gap-2">
                    <Checkbox id={id} checked={!!field.value} onCheckedChange={(c) => field.onChange(c === true)} disabled={f.disabled} />
                    <label htmlFor={id} className="text-sm text-slate-700">{f.placeholder ?? f.label}</label>
                  </div>
                )}
              />
            );
          } else {
            control_ = (
              <Input
                id={id}
                type={type === "datetime" ? "datetime-local" : type}
                step={f.step ?? (type === "number" ? "any" : undefined)}
                min={f.min}
                max={f.max}
                aria-invalid={!!err}
                placeholder={f.placeholder}
                disabled={f.disabled}
                {...register(f.name)}
              />
            );
          }
          return (
            <div key={f.name} className={cn("space-y-1.5", span)}>
              {type !== "checkbox" && (
                <Label htmlFor={id}>
                  {f.label}
                  {f.required && <span className="text-red-600"> *</span>}
                </Label>
              )}
              {type === "checkbox" && <span className="block text-xs font-medium text-slate-600">{f.label}</span>}
              {control_}
              {err ? <p className="text-xs text-red-600">{err}</p> : f.help ? <p className="text-xs text-slate-500">{f.help}</p> : null}
            </div>
          );
        })}
      </div>
      {footer}
      <div className="mt-5 flex items-center justify-end gap-2">
        {cancelHref && <Button variant="outline" asChild><Link href={cancelHref}>Cancel</Link></Button>}
        {onCancel && <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>}
        <Button type="submit" loading={isSubmitting}>{submitLabel}</Button>
      </div>
    </form>
  );
}
