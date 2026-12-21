export type Id = string;
export type Money = string;

export interface PageMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
  from?: number | null;
  to?: number | null;
}

export interface Paginated<T> {
  data: T[];
  meta: PageMeta;
}

export interface One<T> {
  data: T;
}

export interface Option {
  value: string | number;
  label: string;
  hint?: string | null;
  meta?: Record<string, unknown>;
}

export interface Named {
  id: Id;
  name: string;
}

export interface Numbered {
  id: Id;
  number: string;
}

export interface Me {
  id: Id;
  name: string;
  email: string;
  designation: string | null;
  role: { slug: string; name: string };
  permissions: string[];
  unread_notifications: number;
}

export interface Attachment {
  id: Id;
  original_name: string;
  mime_type: string;
  size: number;
  category?: string | null;
  created_at: string;
  uploader?: Named | null;
}

export interface SalesLine {
  id: Id;
  parent_id?: Id | null;
  pricing_mode?: "own" | "itemized";
  item_type: "product" | "service" | "custom";
  product_id: Id | null;
  service_id: Id | null;
  item_code: string | null;
  description: string;
  quantity: string;
  unit: string | null;
  unit_price: Money;
  discount_percent: string;
  tax_rate_id?: Id | null;
  tax_rate: string;
  line_subtotal: Money;
  discount_amount: Money;
  tax_amount: Money;
  line_total: Money;
  unit_cost?: Money;
}

export interface Totals {
  subtotal: Money;
  discount_total: Money;
  tax_total: Money;
  total: Money;
  discount_percent?: string;
}

export interface QuotationActions {
  edit: boolean;
  request_approval: boolean;
  approve: boolean;
  return_to_draft: boolean;
  mark_under_evaluation: boolean;
  mark_approved: boolean;
  mark_rejected: boolean;
  revise: boolean;
  cancel: boolean;
  duplicate: boolean;
  convert: boolean;
}

export interface Quotation extends Totals {
  id: Id;
  number: string;
  display_number: string;
  revision: number;
  customer_id: Id;
  tender_id: Id | null;
  contact_id: Id | null;
  salesperson_id: Id | null;
  quotation_date: string;
  submission_deadline: string | null;
  expiry_date: string | null;
  currency: string;
  cost_total?: Money;
  make?: string | null;
  availability?: string | null;
  warranty?: string | null;
  terms: string | null;
  internal_notes: string | null;
  status: string;
  status_label: string;
  status_reason: string | null;
  approved_at: string | null;
  submitted_at: string | null;
  created_at: string;
  customer?: Named & { code?: string; billing_address?: string | null };
  tender?: { id: Id; number?: string; reference_no: string; title?: string } | null;
  contact?: (Named & { designation?: string | null }) | null;
  salesperson?: Named | null;
  approver?: Named | null;
  creator?: Named | null;
  duplicated_from?: Numbered | null;
  items?: SalesLine[];
  attachments?: Attachment[];
  revisions?: { id: Id; revision: number; status_at_snapshot: string; total: Money; reason: string | null; created_at: string; creator?: Named | null }[];
  purchase_order?: (Numbered & { status: string }) | null;
  actions: QuotationActions;
}

export interface Transition {
  value: string;
  label: string;
}

export interface PurchaseOrderItem extends SalesLine {
  delivered_quantity: string;
  invoiced_quantity: string;
  remaining_to_deliver?: string;
  adjustments?: { id: Id; additional_quantity: string; reason: string; created_at: string }[];
}

export interface PurchaseOrder extends Totals {
  id: Id;
  number: string;
  customer_po_number: string;
  customer_id: Id;
  quotation_id: Id | null;
  tender_id: Id | null;
  po_date: string;
  delivery_deadline: string | null;
  payment_terms_days: number | null;
  delivery_address: string | null;
  status: string;
  status_label: string;
  notes: string | null;
  confirmed_at: string | null;
  completed_at: string | null;
  created_at: string;
  ordered_qty?: string;
  delivered_qty?: string;
  customer?: Named & { code?: string };
  quotation?: { id: Id; number: string; revision: number } | null;
  tender?: { id: Id; number: string; reference_no: string; title: string } | null;
  salesperson?: Named | null;
  creator?: Named | null;
  items?: PurchaseOrderItem[];
  attachments?: Attachment[];
  deliveries?: { id: Id; number: string; scheduled_date: string | null; delivered_date: string | null; status: string }[];
  invoices?: { id: Id; number: string; invoice_date: string; due_date: string; total: Money; paid_amount: Money; credited_amount: Money; status: string }[];
  status_history?: { id: Id; from_status: string | null; to_status: string; note: string | null; created_at: string; changed_by?: Named | null }[];
  supplier_purchase_orders?: { id: Id; number: string; order_date: string; total: Money; status: string; supplier?: Named }[];
  allocations?: { id: Id; quantity: string; status: string; product?: { id: Id; sku: string; name: string }; location?: Named }[];
  fulfilment?: { ordered: number; delivered: number; invoiced: number };
  actions: {
    allowed_transitions: Transition[];
    create_delivery: boolean;
    create_invoice: boolean;
    allocate: boolean;
    adjust: boolean;
    edit: boolean;
  };
}
