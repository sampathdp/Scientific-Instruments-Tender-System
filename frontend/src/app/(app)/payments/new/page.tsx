"use client";

import { useQuery } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/data/page-header";
import { RequirePermission } from "@/components/data/require-permission";
import { LookupSelect } from "@/components/forms/lookup-select";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiErrorBody, apiGet, apiPost, errorMessage } from "@/lib/api";
import { date, money, today } from "@/lib/format";
import { useEnum, useInvalidate } from "@/lib/hooks";
import type { One } from "@/lib/types";
import type { Invoice, Payment } from "@/lib/types-logistics";

const cents = (v: string | number) => Math.round(Number(v || 0) * 100);

function PaymentForm() {
  const p = useSearchParams();
  const router = useRouter();
  const invalidate = useInvalidate();
  const methods = useEnum("payment_method");
  const [customer, setCustomer] = useState(p.get("customer_id") ?? "");
  const [form, setForm] = useState({ payment_date: today(), method: "bank_transfer", amount: "", bank_reference: "", cheque_no: "", bank_name: "", notes: "" });
  const [alloc, setAlloc] = useState<Record<string, string>>({});
  const [confirmDup, setConfirmDup] = useState(false);
  const [dupWarning, setDupWarning] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);

  const { data: invoices } = useQuery({
    queryKey: ["invoices", "open", customer],
    queryFn: () => apiGet<{ data: Invoice[] }>("/invoices", { customer_id: customer, status: "issued,partially_paid,overdue", per_page: 100, sort: "due_date", direction: "asc" }).then((r) => r.data),
    enabled: !!customer,
  });
  const open = useMemo(() => (invoices ?? []).filter((i) => cents(i.outstanding) > 0), [invoices]);

  useEffect(() => {
    const pre = p.get("invoice");
    const inv = open.find((i) => i.id === pre);
    if (inv) {
      setAlloc({ [inv.id]: inv.outstanding });
      setForm((f) => (f.amount ? f : { ...f, amount: inv.outstanding }));
    }
  }, [open, p]);

  const allocated = Object.values(alloc).reduce((s, v) => s + cents(v), 0);
  const amountC = cents(form.amount);
  const needsRef = form.method === "bank_transfer" || form.method === "cheque";

  const autoAllocate = () => {
    let left = amountC;
    const next: Record<string, string> = {};
    for (const inv of open) {
      if (left <= 0) break;
      const take = Math.min(left, cents(inv.outstanding));
      next[inv.id] = (take / 100).toFixed(2);
      left -= take;
    }
    setAlloc(next);
  };

  const submit = async () => {
    const allocations = Object.entries(alloc).filter(([, v]) => cents(v) > 0).map(([invoice_id, amount]) => ({ invoice_id, amount }));
    const local: Record<string, string[]> = {};
    if (!customer) local.customer_id = ["Select a customer."];
    if (amountC <= 0) local.amount = ["Enter the amount received."];
    if (needsRef && !form.bank_reference.trim()) local.bank_reference = ["A bank or cheque reference is required for this method."];
    if (!allocations.length) local.allocations = ["Allocate the payment to at least one invoice."];
    if (allocated > amountC) local.allocations = ["Allocated total exceeds the amount received."];
    for (const [id, v] of Object.entries(alloc)) {
      const inv = open.find((i) => i.id === id);
      if (inv && cents(v) > cents(inv.outstanding)) local.allocations = [`Allocation for ${inv.number} exceeds its outstanding balance.`];
    }
    setErrors(local);
    if (Object.keys(local).length) return;

    setBusy(true);
    try {
      const r = await apiPost<One<Payment>>("/payments", { customer_id: customer, ...form, bank_reference: form.bank_reference || null, cheque_no: form.cheque_no || null, bank_name: form.bank_name || null, notes: form.notes || null, allocations, confirm_duplicate: confirmDup });
      await invalidate("payments", "invoices", "dashboard", "customers");
      toast.success(`Payment ${r.data.number} recorded.`);
      router.push(`/payments/${r.data.id}`);
    } catch (e) {
      const body = apiErrorBody(e);
      if (body.errors?.confirm_duplicate) setDupWarning(body.message ?? "Possible duplicate payment.");
      setErrors(body.errors ?? {});
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const fe = (k: string) => errors[k]?.[0];

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader><CardTitle>Payment received</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1.5"><Label>Customer <span className="text-red-600">*</span></Label>
            <LookupSelect type="customers" value={customer || null} selectedLabel={p.get("customer_label")} onChange={(v) => { setCustomer(v ?? ""); setAlloc({}); }} invalid={!!fe("customer_id")} />
            {fe("customer_id") && <p className="text-xs text-red-600">{fe("customer_id")}</p>}
          </div>
          <div className="space-y-1.5"><Label htmlFor="pd">Payment date <span className="text-red-600">*</span></Label><Input id="pd" type="date" value={form.payment_date} max={today()} onChange={(e) => setForm({ ...form, payment_date: e.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="pm">Method <span className="text-red-600">*</span></Label>
            <NativeSelect id="pm" value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })}>{methods.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}</NativeSelect>
          </div>
          <div className="space-y-1.5"><Label htmlFor="pa">Amount received (LKR) <span className="text-red-600">*</span></Label>
            <Input id="pa" inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} aria-invalid={!!fe("amount")} />
            {fe("amount") && <p className="text-xs text-red-600">{fe("amount")}</p>}
          </div>
          <div className="space-y-1.5"><Label htmlFor="pr">Bank / transfer reference {needsRef && <span className="text-red-600">*</span>}</Label>
            <Input id="pr" value={form.bank_reference} onChange={(e) => setForm({ ...form, bank_reference: e.target.value })} aria-invalid={!!fe("bank_reference")} />
            {fe("bank_reference") ? <p className="text-xs text-red-600">{fe("bank_reference")}</p> : <p className="text-xs text-slate-500">Used to block duplicate recording of the same payment.</p>}
          </div>
          {form.method === "cheque" && <div className="space-y-1.5"><Label htmlFor="pc">Cheque no.</Label><Input id="pc" value={form.cheque_no} onChange={(e) => setForm({ ...form, cheque_no: e.target.value })} /></div>}
          <div className="space-y-1.5"><Label htmlFor="pb">Bank</Label><Input id="pb" value={form.bank_name} onChange={(e) => setForm({ ...form, bank_name: e.target.value })} /></div>
          <div className="space-y-1.5 md:col-span-2"><Label htmlFor="pn">Notes</Label><Textarea id="pn" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Allocate to invoices</CardTitle>
          <Button size="sm" variant="outline" onClick={autoAllocate} disabled={!open.length || amountC <= 0}>Allocate oldest first</Button>
        </CardHeader>
        {!customer ? <CardContent><p className="text-sm text-slate-500">Select a customer to see their open invoices.</p></CardContent> : open.length === 0 ? (
          <CardContent><p className="text-sm text-slate-500">This customer has no open issued invoices.</p></CardContent>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr><th className="px-3 py-2 text-left font-medium">Invoice</th><th className="px-3 py-2 text-left font-medium">Due</th><th className="px-3 py-2 text-right font-medium">Total</th><th className="px-3 py-2 text-right font-medium">Outstanding</th><th className="w-40 px-3 py-2 text-right font-medium">Allocate</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {open.map((inv) => (
                  <tr key={inv.id}>
                    <td className="px-3 py-2"><Link href={`/invoices/${inv.id}`} className="font-medium text-teal-800 hover:underline" target="_blank">{inv.number}</Link> {inv.status === "overdue" && <span className="text-xs text-red-700">overdue</span>}</td>
                    <td className="px-3 py-2">{date(inv.due_date)}</td>
                    <td className="px-3 py-2 text-right tabular">{money(inv.total)}</td>
                    <td className="px-3 py-2 text-right tabular">{money(inv.outstanding)}</td>
                    <td className="px-3 py-2">
                      <Input value={alloc[inv.id] ?? ""} onChange={(e) => setAlloc({ ...alloc, [inv.id]: e.target.value })} inputMode="decimal"
                        className="h-8 text-right text-xs" aria-invalid={cents(alloc[inv.id] ?? 0) > cents(inv.outstanding)} aria-label={`Allocate to ${inv.number}`} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <CardContent className="flex flex-col items-end gap-1 border-t border-slate-100 text-sm">
          <p>Allocated <span className="font-semibold tabular">{money(allocated / 100)}</span> of <span className="tabular">{money(amountC / 100)}</span></p>
          {amountC > allocated && <p className="text-xs text-slate-500">Unallocated: {money((amountC - allocated) / 100)}</p>}
          {fe("allocations") && <p className="text-xs text-red-600">{fe("allocations")}</p>}
        </CardContent>
      </Card>

      {dupWarning && (
        <div className="flex items-start gap-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <div>
            <p>{dupWarning}</p>
            <label className="mt-2 flex items-center gap-2"><Checkbox checked={confirmDup} onCheckedChange={(c) => setConfirmDup(c === true)} /> This is a separate payment; record it anyway.</label>
          </div>
        </div>
      )}

      <div className="flex justify-end gap-2">
        <Button variant="outline" asChild><Link href="/payments">Cancel</Link></Button>
        <Button onClick={submit} loading={busy}>Record payment</Button>
      </div>
    </div>
  );
}

export default function NewPaymentPage() {
  return (
    <RequirePermission permission="payments.manage">
      <PageHeader title="Record customer payment" back="/payments" description="Balances are recalculated on the server; an invoice can never be allocated more than its outstanding amount." />
      <Suspense><PaymentForm /></Suspense>
    </RequirePermission>
  );
}
