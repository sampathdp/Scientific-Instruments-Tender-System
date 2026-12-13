"use client";

import { useQuery } from "@tanstack/react-query";
import { Archive, Pencil, Plus, Star, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { use } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { AttachmentsCard } from "@/components/documents/attachments-card";
import { InfoGrid, Stat } from "@/components/data/info-grid";
import { PageHeader } from "@/components/data/page-header";
import { ErrorState, LoadingBlock } from "@/components/data/states";
import { StatusBadge } from "@/components/data/status-badge";
import { ActionDialog } from "@/components/forms/action-dialog";
import { bool, optEmail, optText, reqText } from "@/components/forms/schemas";
import type { Customer } from "@/components/masters/customer-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/components/auth/auth-provider";
import { apiDelete, apiGet, apiPost, errorMessage } from "@/lib/api";
import { date, money } from "@/lib/format";
import { useInvalidate } from "@/lib/hooks";
import type { One } from "@/lib/types";
import { humanize } from "@/lib/utils";

interface CustomerDetail extends Customer {
  contacts: { id: string; name: string; designation: string | null; department: string | null; phone: string | null; email: string | null; is_primary: boolean }[];
  addresses: { id: string; label: string; address: string; city: string | null; contact_name: string | null; contact_phone: string | null; is_default: boolean }[];
  summary: { quotations: number; tenders: number; purchase_orders: number; invoiced: string; paid: string; outstanding: string };
  recent_quotations: { id: string; number: string; revision: number; quotation_date: string; total: string; status: string }[];
  recent_tenders: { id: string; reference_no: string; title: string; deadline: string; status: string }[];
  recent_purchase_orders: { id: string; number: string; customer_po_number: string; po_date: string; total: string; status: string }[];
  recent_invoices: { id: string; number: string; invoice_date: string; due_date: string; total: string; paid_amount: string; credited_amount: string; status: string }[];
  recent_payments: { id: string; number: string; payment_date: string; method: string; amount: string }[];
}

function Related({ title, rows, empty }: { title: string; rows: { key: string; href: string; label: string; sub: string; status?: string; amount?: string }[]; empty: string }) {
  return (
    <Card>
      <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
      <CardContent className="py-2">
        {rows.length === 0 ? <p className="py-3 text-center text-xs text-slate-500">{empty}</p> : (
          <ul className="divide-y divide-slate-100">
            {rows.map((r) => (
              <li key={r.key} className="flex items-center justify-between gap-3 py-2 text-sm">
                <div className="min-w-0"><Link href={r.href} className="font-medium text-teal-800 hover:underline">{r.label}</Link><p className="truncate text-xs text-slate-500">{r.sub}</p></div>
                <span className="flex shrink-0 items-center gap-3">{r.status && <StatusBadge status={r.status} />}{r.amount && <span className="tabular">{money(r.amount)}</span>}</span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export default function CustomerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { can } = useAuth();
  const invalidate = useInvalidate();
  const { data: c, error } = useQuery({ queryKey: ["customers", id], queryFn: () => apiGet<One<CustomerDetail>>(`/customers/${id}`).then((r) => r.data) });
  if (error) return <ErrorState error={error} />;
  if (!c) return <LoadingBlock rows={8} />;
  const manage = can("customers.manage");
  const refresh = () => invalidate("customers");

  return (
    <div className="space-y-5">
      <PageHeader
        back="/customers"
        title={c.name}
        meta={!c.is_active && <Badge>Inactive</Badge>}
        description={`${c.code} · ${humanize(c.institution_type)}${c.city ? ` · ${c.city}` : ""}`}
        actions={manage && (
          <>
            {can("quotations.manage") && (
              <Button size="sm" variant="outline" asChild>
                <Link href={`/quotations/new?${new URLSearchParams({ customer_id: c.id, customer_label: c.name })}`}><Plus /> Quotation</Link>
              </Button>
            )}
            <Button size="sm" variant="outline" asChild><Link href={`/customers/${id}/edit`}><Pencil /> Edit</Link></Button>
            <ActionDialog
              trigger={<Button size="sm" variant="ghost" className="text-red-700"><Archive /> Archive</Button>}
              title="Archive customer"
              description="Archived customers are hidden from lists and lookups. Existing documents are kept."
              destructive
              submitLabel="Archive"
              onSubmit={async () => { await apiDelete(`/customers/${id}`); await refresh(); router.push("/customers"); }}
              successMessage="Customer archived."
            />
          </>
        )}
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Tenders" value={c.summary.tenders} />
        <Stat label="Quotations" value={c.summary.quotations} />
        <Stat label="Purchase orders" value={c.summary.purchase_orders} />
        <Stat label="Invoiced (LKR)" value={money(c.summary.invoiced)} />
        <Stat label="Paid (LKR)" value={money(c.summary.paid)} />
        <Stat label="Outstanding (LKR)" value={money(c.summary.outstanding)} tone={Number(c.summary.outstanding) > 0 ? "warn" : "default"} />
      </div>
      <Card>
        <CardContent>
          <InfoGrid cols={4} items={[
            ["Main contact", c.contact_person], ["Phone", c.phone], ["Email", c.email], ["Registration no.", c.registration_no],
            ["Payment terms", c.payment_terms_days !== null ? `${c.payment_terms_days} days` : null], ["Credit limit (LKR)", c.credit_limit ? money(c.credit_limit) : null],
            ["Province", c.province], ["City", c.city],
            ["Billing address", <span key="b" className="whitespace-pre-line">{c.billing_address}</span>],
            ["Delivery address", <span key="d" className="whitespace-pre-line">{c.delivery_address}</span>],
            ["Notes", c.notes],
          ]} />
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Contacts</CardTitle>
            {manage && (
              <ActionDialog
                trigger={<Button size="sm" variant="outline"><Plus /> Add</Button>}
                title="Add contact"
                fields={[
                  { name: "name", label: "Name", required: true }, { name: "designation", label: "Designation" }, { name: "department", label: "Department" },
                  { name: "phone", label: "Phone" }, { name: "email", label: "Email", type: "email" }, { name: "is_primary", label: "Primary", type: "checkbox", placeholder: "Primary contact" },
                ]}
                schema={z.object({ name: reqText("Name"), designation: optText(255), department: optText(255), phone: optText(40), email: optEmail, is_primary: bool })}
                defaultValues={{ is_primary: false }}
                submitLabel="Add contact"
                onSubmit={(v) => apiPost(`/customers/${id}/contacts`, v).then(refresh)}
                successMessage="Contact added."
              />
            )}
          </CardHeader>
          <CardContent className="py-2">
            {c.contacts.length === 0 ? <p className="py-3 text-center text-xs text-slate-500">No contacts.</p> : (
              <ul className="divide-y divide-slate-100">
                {c.contacts.map((p) => (
                  <li key={p.id} className="flex items-start justify-between gap-3 py-2 text-sm">
                    <div>
                      <p className="font-medium">{p.name} {p.is_primary && <Star className="inline size-3.5 fill-amber-400 text-amber-400" aria-label="Primary" />}</p>
                      <p className="text-xs text-slate-500">{[p.designation, p.department].filter(Boolean).join(" · ")}</p>
                      <p className="text-xs text-slate-500">{[p.phone, p.email].filter(Boolean).join(" · ")}</p>
                    </div>
                    {manage && (
                      <Button size="icon" variant="ghost" aria-label={`Remove ${p.name}`} onClick={() => {
                        if (window.confirm(`Remove contact ${p.name}?`)) apiDelete(`/customers/${id}/contacts/${p.id}`).then(refresh).then(() => toast.success("Contact removed.")).catch((e) => toast.error(errorMessage(e)));
                      }}><Trash2 className="text-slate-400" /></Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Delivery addresses</CardTitle>
            {manage && (
              <ActionDialog
                trigger={<Button size="sm" variant="outline"><Plus /> Add</Button>}
                title="Add address"
                fields={[
                  { name: "label", label: "Label", required: true, placeholder: "e.g. Main stores, ICU" }, { name: "address", label: "Address", type: "textarea", required: true },
                  { name: "city", label: "City" }, { name: "contact_name", label: "Site contact" }, { name: "contact_phone", label: "Site phone" },
                  { name: "is_default", label: "Default", type: "checkbox", placeholder: "Default delivery address" },
                ]}
                schema={z.object({ label: reqText("Label", 100), address: reqText("Address", 1000), city: optText(80), contact_name: optText(255), contact_phone: optText(40), is_default: bool })}
                defaultValues={{ is_default: false }}
                submitLabel="Add address"
                onSubmit={(v) => apiPost(`/customers/${id}/addresses`, v).then(refresh)}
                successMessage="Address added."
              />
            )}
          </CardHeader>
          <CardContent className="py-2">
            {c.addresses.length === 0 ? <p className="py-3 text-center text-xs text-slate-500">No additional addresses.</p> : (
              <ul className="divide-y divide-slate-100">
                {c.addresses.map((a) => (
                  <li key={a.id} className="flex items-start justify-between gap-3 py-2 text-sm">
                    <div>
                      <p className="font-medium">{a.label} {a.is_default && <Badge tone="teal">Default</Badge>}</p>
                      <p className="whitespace-pre-line text-xs text-slate-600">{a.address}</p>
                      <p className="text-xs text-slate-500">{[a.contact_name, a.contact_phone].filter(Boolean).join(" · ")}</p>
                    </div>
                    {manage && (
                      <Button size="icon" variant="ghost" aria-label={`Remove ${a.label}`} onClick={() => {
                        if (window.confirm(`Remove address ${a.label}?`)) apiDelete(`/customers/${id}/addresses/${a.id}`).then(refresh).then(() => toast.success("Address removed.")).catch((e) => toast.error(errorMessage(e)));
                      }}><Trash2 className="text-slate-400" /></Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 xl:grid-cols-3">
        <Related title="Recent tenders" empty="No tenders." rows={c.recent_tenders.map((t) => ({ key: t.id, href: `/tenders/${t.id}`, label: t.reference_no, sub: `${t.title} · closes ${date(t.deadline)}`, status: t.status }))} />
        <Related title="Recent quotations" empty="No quotations." rows={c.recent_quotations.map((q) => ({ key: q.id, href: `/quotations/${q.id}`, label: q.revision ? `${q.number} Rev.${q.revision}` : q.number, sub: date(q.quotation_date), status: q.status, amount: q.total }))} />
        <Related title="Recent purchase orders" empty="No purchase orders." rows={c.recent_purchase_orders.map((p) => ({ key: p.id, href: `/purchase-orders/${p.id}`, label: p.number, sub: `${p.customer_po_number} · ${date(p.po_date)}`, status: p.status, amount: p.total }))} />
        <Related title="Recent invoices" empty="No invoices." rows={c.recent_invoices.map((i) => ({ key: i.id, href: `/invoices/${i.id}`, label: i.number, sub: `Due ${date(i.due_date)}`, status: i.status, amount: i.total }))} />
        <Related title="Recent payments" empty="No payments." rows={c.recent_payments.map((p) => ({ key: p.id, href: `/payments/${p.id}`, label: p.number, sub: `${date(p.payment_date)} · ${humanize(p.method)}`, amount: p.amount }))} />
      </div>
      <AttachmentsCard type="customer" id={id} canManage={manage} />
    </div>
  );
}
