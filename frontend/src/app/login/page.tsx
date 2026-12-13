"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Activity, ShieldCheck } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiErrorBody, ensureCsrfCookie, errorMessage, http } from "@/lib/api";
import { ME_KEY } from "@/components/auth/auth-provider";

const schema = z.object({
  email: z.string().trim().min(1, "Email is required.").email("Enter a valid email address."),
  password: z.string().min(1, "Password is required."),
});
type Values = z.infer<typeof schema>;

const DEMO_ACCOUNTS = [
  ["admin@medicore.demo", "Super Administrator"],
  ["manager@medicore.demo", "Management"],
  ["sales@medicore.demo", "Salesperson"],
  ["finance@medicore.demo", "Finance Officer"],
  ["purchasing@medicore.demo", "Purchasing Officer"],
  ["operations@medicore.demo", "Operations Officer"],
] as const;

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const qc = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, setValue, formState: { errors, isSubmitting } } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = async (values: Values) => {
    setFormError(null);
    try {
      await ensureCsrfCookie();
      await http.post("/auth/login", values);
      await qc.invalidateQueries({ queryKey: ME_KEY });
      const next = params.get("next");
      router.replace(next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard");
    } catch (e) {
      const body = apiErrorBody(e);
      setFormError(body.errors?.email?.[0] ?? errorMessage(e));
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <div className="space-y-1.5">
        <Label htmlFor="email">Email</Label>
        <Input id="email" type="email" autoComplete="username" aria-invalid={!!errors.email} {...register("email")} />
        {errors.email && <p className="text-xs text-red-600">{errors.email.message}</p>}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="password">Password</Label>
        <Input id="password" type="password" autoComplete="current-password" aria-invalid={!!errors.password} {...register("password")} />
        {errors.password && <p className="text-xs text-red-600">{errors.password.message}</p>}
      </div>
      {formError && <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</div>}
      <Button type="submit" className="w-full" loading={isSubmitting}>Sign in</Button>

      <div className="rounded-md border border-dashed border-slate-300 bg-slate-50 p-3">
        <p className="mb-2 text-xs font-medium text-slate-600">Demo accounts (password in the README)</p>
        <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
          {DEMO_ACCOUNTS.map(([email, role]) => (
            <button
              key={email}
              type="button"
              onClick={() => setValue("email", email, { shouldValidate: true })}
              className="rounded px-2 py-1 text-left text-xs text-slate-700 hover:bg-white hover:shadow-sm"
            >
              <span className="block font-medium">{role}</span>
              <span className="text-slate-500">{email}</span>
            </button>
          ))}
        </div>
      </div>
    </form>
  );
}

export default function LoginPage() {
  return (
    <div className="flex min-h-screen">
      <div className="hidden w-[44%] flex-col justify-between bg-navy-900 p-10 text-white lg:flex">
        <div className="flex items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-lg bg-teal-500/20 text-teal-300"><Activity className="size-5" /></div>
          <div>
            <p className="font-semibold">Scientific Instruments (Pvt) Ltd</p>
            <p className="text-xs text-slate-300">Business Management System</p>
          </div>
        </div>
        <div className="max-w-md space-y-4">
          <h1 className="text-3xl font-semibold leading-tight">Tenders, procurement, deliveries and finance in one place.</h1>
          <p className="text-sm leading-relaxed text-slate-300">
            Quotations to customer purchase orders, supplier purchasing to goods receipt, partial deliveries, invoicing and payment
            allocation, with role-based access and a full audit trail.
          </p>
        </div>
        <div className="flex items-start gap-2 rounded-lg bg-white/5 p-3 text-xs text-slate-300">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-amber-300" />
          <p>
            DEMO ENVIRONMENT. Scientific Instruments (Pvt) Ltd, its customers, suppliers, tenders and awards are fictional and are
            not associated with any real institution.
          </p>
        </div>
      </div>
      <div className="flex flex-1 items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="mb-6">
            <span className="inline-block rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-amber-800">DEMO</span>
            <h2 className="mt-2 text-xl font-semibold text-slate-900">Sign in</h2>
            <p className="text-sm text-slate-500">Use one of the demo accounts to explore each role.</p>
          </div>
          <Suspense>
            <LoginForm />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
