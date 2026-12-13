"use client";

import { useQuery } from "@tanstack/react-query";
import { Pencil, Plus } from "lucide-react";
import { z } from "zod";
import { PageHeader } from "@/components/data/page-header";
import { RequirePermission } from "@/components/data/require-permission";
import { ErrorState, LoadingBlock } from "@/components/data/states";
import { ActionDialog } from "@/components/forms/action-dialog";
import { EntityForm, type FieldDef } from "@/components/forms/entity-form";
import { bool, optEmail, optText, reqNumber, reqText } from "@/components/forms/schemas";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/components/auth/auth-provider";
import { apiGet, apiPost, apiPut } from "@/lib/api";
import { useInvalidate } from "@/lib/hooks";
import { humanize } from "@/lib/utils";

interface Rules { quotation_deadline_days: number; quotation_expiry_days: number; tender_deadline_days: number; delivery_deadline_days: number; low_stock_enabled: boolean; overdue_invoice_enabled: boolean; payment_received_enabled: boolean; approval_requests_enabled: boolean }
interface Company { company_name: string; legal_name: string | null; registration_no: string | null; vat_no: string | null; address: string | null; phone: string | null; email: string | null; website: string | null; currency: string; timezone: string; bank_details: string | null; quotation_terms: string | null; invoice_terms: string | null; default_payment_terms_days: number; default_quotation_validity_days: number; allow_negative_stock: boolean; notification_rules: Rules }
interface TaxRate { id: string; code: string; name: string; rate: string; is_default: boolean; is_active: boolean }
interface Sequence { id: number; document_type: string; prefix: string; year: number; next_number: number; padding: number; format: string }
interface Settings { company: Company; tax_rates: TaxRate[]; sequences: Sequence[] }

const FORMATS = ["{prefix}-{year}-{number}", "{prefix}/{year}/{number}", "{prefix}{year}{number}", "{prefix}-{number}"];
const preview = (s: { prefix: string; format: string; padding: number; next_number: number; year: number }) =>
  s.format.replace("{prefix}", s.prefix).replace("{year}", String(s.year)).replace("{number}", String(s.next_number).padStart(s.padding, "0"));
const intField = (label: string, min: number, max: number) => z.union([z.string(), z.number()]).refine((v) => Number.isInteger(Number(v)) && Number(v) >= min && Number(v) <= max, `${label} must be a whole number from ${min} to ${max}.`);

export default function SettingsPage() {
  return (
    <RequirePermission permission="settings.view">
      <SettingsContent />
    </RequirePermission>
  );
}

function SettingsContent() {
  const { can } = useAuth();
  const manage = can("settings.manage");
  const invalidate = useInvalidate();
  const { data, error } = useQuery({ queryKey: ["settings"], queryFn: () => apiGet<{ data: Settings }>("/settings").then((r) => r.data) });
  if (error) return <ErrorState error={error} />;
  if (!data) return <LoadingBlock rows={6} />;
  const c = data.company;
  const refresh = () => invalidate("settings", "lookup");

  const companyFields: FieldDef[] = [
    { name: "company_name", label: "Trading name", required: true }, { name: "legal_name", label: "Legal name" },
    { name: "registration_no", label: "Registration no." }, { name: "vat_no", label: "VAT no." },
    { name: "phone", label: "Phone" }, { name: "email", label: "Email", type: "email" }, { name: "website", label: "Website" },
    { name: "address", label: "Address", type: "textarea" }, { name: "bank_details", label: "Bank details (printed on invoices)", type: "textarea" },
    { name: "default_payment_terms_days", label: "Default payment terms (days)", type: "number" },
    { name: "default_quotation_validity_days", label: "Default quotation validity (days)", type: "number" },
    { name: "quotation_terms", label: "Quotation terms & conditions", type: "textarea", span: 2 },
    { name: "invoice_terms", label: "Invoice terms", type: "textarea", span: 2 },
  ];
  const ruleFields: FieldDef[] = [
    { name: "quotation_deadline_days", label: "Quotation submission deadline – warn days before", type: "number" },
    { name: "quotation_expiry_days", label: "Quotation expiry – warn days before", type: "number" },
    { name: "tender_deadline_days", label: "Tender closing date – warn days before", type: "number" },
    { name: "delivery_deadline_days", label: "Customer delivery deadline – warn days before", type: "number" },
    { name: "low_stock_enabled", label: "Low stock alerts", type: "checkbox" },
    { name: "overdue_invoice_enabled", label: "Overdue invoice alerts", type: "checkbox" },
    { name: "payment_received_enabled", label: "Payment received alerts", type: "checkbox" },
    { name: "approval_requests_enabled", label: "Quotation approval requests", type: "checkbox" },
  ];

  return (
    <>
      <PageHeader title="Settings" description={`${c.company_name} · currency ${c.currency} · timezone ${c.timezone}`} />
      {!manage && <p className="mb-4 rounded-md bg-slate-100 px-3 py-2 text-sm text-slate-600">Read-only: your role can view but not change settings.</p>}
      <Tabs defaultValue="company">
        <TabsList>
          <TabsTrigger value="company">Company</TabsTrigger>
          <TabsTrigger value="notifications">Notification rules</TabsTrigger>
          <TabsTrigger value="inventory">Inventory</TabsTrigger>
          <TabsTrigger value="tax">Tax rates</TabsTrigger>
          <TabsTrigger value="numbering">Document numbering</TabsTrigger>
        </TabsList>
        <TabsContent value="company">
          <Card><CardContent className="py-5">
            <fieldset disabled={!manage}>
              <EntityForm fields={companyFields}
                schema={z.object({ company_name: reqText("Trading name"), legal_name: optText(255), registration_no: optText(60), vat_no: optText(60), phone: optText(40), email: optEmail, website: optText(255), address: optText(1000), bank_details: optText(2000), default_payment_terms_days: intField("Payment terms", 0, 365), default_quotation_validity_days: intField("Validity", 1, 365), quotation_terms: optText(5000), invoice_terms: optText(5000) })}
                defaultValues={c as unknown as Record<string, unknown>}
                onSubmit={(v) => apiPut("/settings", { ...v, default_payment_terms_days: Number(v.default_payment_terms_days), default_quotation_validity_days: Number(v.default_quotation_validity_days) }).then(refresh)}
                submitLabel="Save company details" successMessage="Company settings saved." />
            </fieldset>
          </CardContent></Card>
        </TabsContent>
        <TabsContent value="notifications">
          <Card>
            <CardHeader><CardTitle>When should the system notify users?</CardTitle><span className="text-xs text-slate-500">Checked by the scheduled scanner (php artisan medicore:scan, hourly).</span></CardHeader>
            <CardContent>
              <fieldset disabled={!manage}>
                <EntityForm fields={ruleFields}
                  schema={z.object({ quotation_deadline_days: intField("Days", 0, 60), quotation_expiry_days: intField("Days", 0, 60), tender_deadline_days: intField("Days", 0, 60), delivery_deadline_days: intField("Days", 0, 60), low_stock_enabled: bool, overdue_invoice_enabled: bool, payment_received_enabled: bool, approval_requests_enabled: bool })}
                  defaultValues={c.notification_rules as unknown as Record<string, unknown>}
                  onSubmit={(v) => apiPut("/settings", { notification_rules: { ...v, quotation_deadline_days: Number(v.quotation_deadline_days), quotation_expiry_days: Number(v.quotation_expiry_days), tender_deadline_days: Number(v.tender_deadline_days), delivery_deadline_days: Number(v.delivery_deadline_days) } }).then(refresh)}
                  submitLabel="Save rules" successMessage="Notification rules saved." />
              </fieldset>
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="inventory">
          <Card><CardContent className="flex flex-wrap items-center justify-between gap-3 py-5">
            <div>
              <p className="font-medium">Negative stock</p>
              <p className="text-sm text-slate-500">Currently <strong>{c.allow_negative_stock ? "allowed" : "not allowed"}</strong>. When not allowed, deliveries and adjustments that would take available stock below zero are refused.</p>
            </div>
            {manage && (
              <ActionDialog trigger={<Button variant="outline">{c.allow_negative_stock ? "Disallow negative stock" : "Allow negative stock"}</Button>}
                title={c.allow_negative_stock ? "Disallow negative stock" : "Allow negative stock"}
                description={c.allow_negative_stock ? "Stock-reducing operations will be refused when stock is insufficient." : "Not recommended: deliveries could be posted without matching stock, which distorts cost and profitability figures."}
                submitLabel="Confirm" destructive={!c.allow_negative_stock}
                onSubmit={() => apiPut("/settings", { allow_negative_stock: !c.allow_negative_stock }).then(refresh)} successMessage="Inventory setting saved." />
            )}
          </CardContent></Card>
        </TabsContent>
        <TabsContent value="tax">
          <Card>
            <CardHeader><CardTitle>Tax rates</CardTitle>
              {manage && (
                <ActionDialog trigger={<Button size="sm"><Plus /> Add tax rate</Button>} title="New tax rate"
                  fields={[{ name: "code", label: "Code", required: true }, { name: "name", label: "Name", required: true }, { name: "rate", label: "Rate (%)", type: "number", required: true, step: "0.001" }, { name: "is_default", label: "Default for new products and services", type: "checkbox" }]}
                  schema={z.object({ code: reqText("Code", 30), name: reqText("Name", 100), rate: reqNumber("Rate", 0, { max: 100 }), is_default: bool })}
                  defaultValues={{ is_default: false }} submitLabel="Create" onSubmit={(v) => apiPost("/settings/tax-rates", v).then(refresh)} successMessage="Tax rate created." />
              )}
            </CardHeader>
            <p className="px-5 pb-2 text-xs text-slate-500">Rates are copied onto each document line when it is created, so changing a rate never alters existing quotations or invoices.</p>
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-4 py-2 text-left font-medium">Code</th><th className="px-4 py-2 text-left font-medium">Name</th><th className="px-4 py-2 text-right font-medium">Rate</th><th className="px-4 py-2 text-left font-medium">Status</th><th /></tr></thead>
              <tbody className="divide-y divide-slate-100">{data.tax_rates.map((t) => (
                <tr key={t.id}>
                  <td className="px-4 py-2 font-medium">{t.code}</td><td className="px-4 py-2">{t.name}</td><td className="px-4 py-2 text-right tabular">{Number(t.rate)}%</td>
                  <td className="px-4 py-2"><span className="flex gap-1">{t.is_default && <Badge tone="teal">Default</Badge>}{t.is_active ? <Badge tone="green">Active</Badge> : <Badge tone="gray">Inactive</Badge>}</span></td>
                  <td className="px-4 py-2 text-right">{manage && (
                    <ActionDialog trigger={<Button size="sm" variant="ghost" aria-label={`Edit ${t.code}`}><Pencil /></Button>} title={`Edit ${t.code}`}
                      fields={[{ name: "name", label: "Name", required: true }, { name: "rate", label: "Rate (%)", type: "number", required: true, step: "0.001" }, { name: "is_default", label: "Default", type: "checkbox" }, { name: "is_active", label: "Active", type: "checkbox" }]}
                      schema={z.object({ name: reqText("Name", 100), rate: reqNumber("Rate", 0, { max: 100 }), is_default: bool, is_active: bool })}
                      defaultValues={{ name: t.name, rate: Number(t.rate), is_default: t.is_default, is_active: t.is_active }} submitLabel="Save"
                      onSubmit={(v) => apiPut(`/settings/tax-rates/${t.id}`, v).then(refresh)} successMessage="Tax rate updated." />
                  )}</td>
                </tr>))}</tbody>
            </table>
          </Card>
        </TabsContent>
        <TabsContent value="numbering">
          <Card>
            <CardHeader><CardTitle>Document numbering ({data.sequences[0]?.year})</CardTitle><span className="text-xs text-slate-500">Numbers are allocated inside database transactions and restart each calendar year. The next number can be raised but never lowered.</span></CardHeader>
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-4 py-2 text-left font-medium">Document</th><th className="px-4 py-2 text-left font-medium">Prefix</th><th className="px-4 py-2 text-left font-medium">Format</th><th className="px-4 py-2 text-right font-medium">Next number</th><th className="px-4 py-2 text-left font-medium">Next document</th><th /></tr></thead>
              <tbody className="divide-y divide-slate-100">{data.sequences.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-2 font-medium">{humanize(s.document_type)}</td><td className="px-4 py-2">{s.prefix}</td><td className="px-4 py-2 font-mono text-xs">{s.format}</td>
                  <td className="px-4 py-2 text-right tabular">{s.next_number}</td><td className="px-4 py-2 font-mono text-xs">{preview(s)}</td>
                  <td className="px-4 py-2 text-right">{manage && (
                    <ActionDialog trigger={<Button size="sm" variant="ghost" aria-label={`Edit ${s.document_type} numbering`}><Pencil /></Button>} title={`${humanize(s.document_type)} numbering`}
                      fields={[{ name: "prefix", label: "Prefix (A–Z, 0–9, -)", required: true }, { name: "format", label: "Format", type: "select", options: FORMATS.map((f) => ({ value: f, label: f })), required: true }, { name: "padding", label: "Digits", type: "number", required: true }, { name: "next_number", label: "Next number", type: "number", required: true, min: String(s.next_number) }]}
                      schema={z.object({ prefix: z.string().trim().regex(/^[A-Z0-9-]{1,20}$/, "Use capital letters, digits and hyphens."), format: z.string().min(1), padding: intField("Digits", 3, 8), next_number: intField("Next number", s.next_number, 99999999) })}
                      defaultValues={{ prefix: s.prefix, format: s.format, padding: s.padding, next_number: s.next_number }} submitLabel="Save"
                      onSubmit={(v) => apiPut(`/settings/sequences/${s.id}`, { ...v, padding: Number(v.padding), next_number: Number(v.next_number) }).then(refresh)} successMessage="Numbering updated." />
                  )}</td>
                </tr>))}</tbody>
            </table>
          </Card>
        </TabsContent>
      </Tabs>
    </>
  );
}
