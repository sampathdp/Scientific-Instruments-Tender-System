"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { z } from "zod";
import { EntityForm, type FieldDef } from "@/components/forms/entity-form";
import { bool, optNumber, optText, reqNumber, reqText } from "@/components/forms/schemas";
import { apiPost, apiPut } from "@/lib/api";
import { useLookup } from "@/lib/hooks";
import type { One } from "@/lib/types";

export interface Product {
  id: string;
  sku: string;
  name: string;
  category_id: string | null;
  brand: string | null;
  model: string | null;
  manufacturer?: string | null;
  description?: string | null;
  unit: string;
  purchase_price: string;
  average_cost: string;
  selling_price: string;
  tax_rate_id: string | null;
  min_stock_level: string;
  is_serialized: boolean;
  track_batches?: boolean;
  image_path: string | null;
  is_active: boolean;
  category?: { id: string; name: string } | null;
  tax_rate?: { id: string; name: string; rate: string } | null;
}

export interface Service {
  id: string;
  code: string;
  name: string;
  category_id: string | null;
  description: string | null;
  unit: string | null;
  selling_price: string;
  cost: string | null;
  tax_rate_id: string | null;
  is_active: boolean;
  category?: { id: string; name: string } | null;
  tax_rate?: { id: string; name: string; rate: string } | null;
}

const productSchema = z.object({
  sku: reqText("SKU", 50), name: reqText("Name"), category_id: z.string().optional().nullable(), brand: optText(100), model: optText(100),
  manufacturer: optText(150), description: optText(5000), unit: optText(30), purchase_price: optNumber(0), selling_price: reqNumber("Selling price", 0),
  tax_rate_id: z.string().optional().nullable(), min_stock_level: optNumber(0), is_serialized: bool, track_batches: bool, is_active: bool,
});

export function ProductForm({ product }: { product?: Product }) {
  const router = useRouter();
  const qc = useQueryClient();
  const taxRates = useLookup("tax-rates").data ?? [];
  const fields: FieldDef[] = [
    { name: "sku", label: "SKU", required: true },
    { name: "name", label: "Name", required: true, span: 2 },
    { name: "category_id", label: "Category", type: "lookup", lookup: "categories", lookupParams: { kind: "product" }, selectedLabel: product?.category?.name },
    { name: "brand", label: "Brand" },
    { name: "model", label: "Model" },
    { name: "manufacturer", label: "Manufacturer" },
    { name: "unit", label: "Unit of measure", placeholder: "Unit, Box, Set…" },
    { name: "tax_rate_id", label: "Tax rate", type: "select", options: taxRates, placeholder: "Company default" },
    { name: "purchase_price", label: "Last purchase price (LKR)", type: "number", min: "0" },
    { name: "selling_price", label: "Selling price (LKR)", type: "number", required: true, min: "0" },
    { name: "min_stock_level", label: "Minimum stock level", type: "number", min: "0", help: "A low-stock alert is raised below this level." },
    { name: "description", label: "Description", type: "textarea", span: 3 },
    { name: "is_serialized", label: "Tracking", type: "checkbox", placeholder: "Serial numbers required (equipment)", disabled: !!product },
    { name: "track_batches", label: "Batches", type: "checkbox", placeholder: "Track batch / lot numbers" },
    { name: "is_active", label: "Status", type: "checkbox", placeholder: "Active" },
  ];
  const defaults = useMemo(() => {
    const p = product;
    return {
      sku: p?.sku ?? "", name: p?.name ?? "", category_id: p?.category_id ?? "", brand: p?.brand ?? "", model: p?.model ?? "", manufacturer: p?.manufacturer ?? "",
      description: p?.description ?? "", unit: p?.unit ?? "Unit", purchase_price: p?.purchase_price ?? "", selling_price: p?.selling_price ?? "",
      tax_rate_id: p?.tax_rate_id ?? "", min_stock_level: p?.min_stock_level ?? "0", is_serialized: p?.is_serialized ?? false, track_batches: p?.track_batches ?? false, is_active: p?.is_active ?? true,
    };
  }, [product]);
  return (
    <EntityForm
      fields={fields} schema={productSchema} defaultValues={defaults} columns={3}
      cancelHref={product ? `/products/${product.id}` : "/products"}
      submitLabel={product ? "Save changes" : "Create product"}
      successMessage={product ? "Product updated." : "Product created."}
      onSubmit={async (v) => {
        const body = { ...v };
        if (product) delete body.is_serialized;
        const r = product ? await apiPut<One<Product>>(`/products/${product.id}`, body) : await apiPost<One<Product>>("/products", body);
        await qc.invalidateQueries({ queryKey: ["products"] });
        router.push(`/products/${r.data.id}`);
      }}
    />
  );
}

const serviceSchema = z.object({
  code: reqText("Code", 50), name: reqText("Name"), category_id: z.string().optional().nullable(), description: optText(5000), unit: optText(30),
  selling_price: reqNumber("Selling price", 0), cost: optNumber(0), tax_rate_id: z.string().optional().nullable(), is_active: bool,
});

export function ServiceForm({ service, onDone }: { service?: Service; onDone: () => void }) {
  const qc = useQueryClient();
  const taxRates = useLookup("tax-rates").data ?? [];
  const fields: FieldDef[] = [
    { name: "code", label: "Code", required: true },
    { name: "name", label: "Name", required: true },
    { name: "category_id", label: "Category", type: "lookup", lookup: "categories", lookupParams: { kind: "service" }, selectedLabel: service?.category?.name },
    { name: "unit", label: "Unit", placeholder: "Visit, Year, Device…" },
    { name: "selling_price", label: "Selling price (LKR)", type: "number", required: true, min: "0" },
    { name: "cost", label: "Internal cost (LKR)", type: "number", min: "0" },
    { name: "tax_rate_id", label: "Tax rate", type: "select", options: taxRates, placeholder: "Company default" },
    { name: "description", label: "Description", type: "textarea", span: 2 },
    { name: "is_active", label: "Status", type: "checkbox", placeholder: "Active" },
  ];
  const defaults = useMemo(() => ({
    code: service?.code ?? "", name: service?.name ?? "", category_id: service?.category_id ?? "", description: service?.description ?? "", unit: service?.unit ?? "",
    selling_price: service?.selling_price ?? "", cost: service?.cost ?? "", tax_rate_id: service?.tax_rate_id ?? "", is_active: service?.is_active ?? true,
  }), [service]);
  return (
    <EntityForm
      fields={fields} schema={serviceSchema} defaultValues={defaults} onCancel={onDone}
      submitLabel={service ? "Save changes" : "Create service"} successMessage={service ? "Service updated." : "Service created."}
      onSubmit={async (v) => {
        if (service) await apiPut(`/services/${service.id}`, v); else await apiPost("/services", v);
        await qc.invalidateQueries({ queryKey: ["services"] });
        onDone();
      }}
    />
  );
}
