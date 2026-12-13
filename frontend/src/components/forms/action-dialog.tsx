"use client";

import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { errorMessage } from "@/lib/api";
import { EntityForm, type FieldDef } from "./entity-form";

interface Props {
  trigger: ReactNode;
  title: string;
  description?: ReactNode;
  fields?: FieldDef[];
  schema?: z.ZodType;
  defaultValues?: Record<string, unknown>;
  submitLabel?: string;
  destructive?: boolean;
  wide?: boolean;
  onSubmit: (values: Record<string, unknown>) => Promise<unknown>;
  successMessage?: string;
  children?: ReactNode;
}

const EMPTY = {};

/** Dialog that either confirms an action or collects a few fields before running it. */
export function ActionDialog({ trigger, title, description, fields, schema, defaultValues = EMPTY, submitLabel = "Confirm", destructive, wide, onSubmit, successMessage, children }: Props) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const run = async (values: Record<string, unknown>) => {
    await onSubmit(values);
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent title={title} description={description} wide={wide}>
        {children}
        {fields && fields.length > 0 ? (
          <EntityForm
            fields={fields}
            schema={schema ?? z.object({})}
            defaultValues={defaultValues}
            onSubmit={run}
            submitLabel={submitLabel}
            onCancel={() => setOpen(false)}
            columns={1}
            successMessage={successMessage}
          />
        ) : (
          <div className="mt-2 flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button
              variant={destructive ? "destructive" : "default"}
              loading={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await run({});
                  if (successMessage) toast.success(successMessage);
                } catch (e) {
                  toast.error(errorMessage(e));
                } finally {
                  setBusy(false);
                }
              }}
            >
              {submitLabel}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
