import type { Attachment, Named, Totals, SalesLine } from "./types";

export interface DeliveryItem {
  id: string;
  purchase_order_item_id: string;
  item_type: "product" | "service";
  description: string;
  quantity: string;
  delivered_quantity: string | null;
  unit_cost: string | null;
  batch_number: string | null;
  product?: { id: string; sku: string; name: string; unit: string; is_serialized: boolean } | null;
  service?: { id: string; code: string; name: string } | null;
  serials?: { id: string; serial_number: string }[];
}

export interface Delivery {
  id: string;
  number: string;
  purchase_order_id: string;
  customer_id: string;
  scheduled_date: string | null;
  dispatched_date: string | null;
  delivered_date: string | null;
  delivery_address: string | null;
  recipient_name: string | null;
  recipient_designation: string | null;
  recipient_phone: string | null;
  vehicle_no: string | null;
  driver_name: string | null;
  requires_installation: boolean;
  status: string;
  status_label: string;
  stock_issued: boolean;
  notes: string | null;
  created_at: string;
  customer?: Named & { code?: string };
  purchase_order?: { id: string; number: string; customer_po_number: string; delivery_deadline: string | null };
  location?: Named;
  creator?: Named;
  items?: DeliveryItem[];
  installations?: { id: string; delivery_item_id: string | null; scheduled_date: string; completed_date: string | null; technician: string | null; customer_signoff_name: string | null; status: string; notes: string | null; completed_by?: Named | null }[];
  attachments?: Attachment[];
  actions: { schedule: boolean; dispatch: boolean; confirm: boolean; schedule_installation: boolean; complete_installation: boolean; complete: boolean; cancel: boolean; invoice: boolean };
}

export interface Invoice extends Totals {
  id: string;
  number: string;
  customer_id: string;
  purchase_order_id: string;
  delivery_id: string | null;
  invoice_date: string;
  due_date: string;
  payment_terms_days: number | null;
  cost_total?: string;
  paid_amount: string;
  credited_amount: string;
  outstanding: string;
  status: string;
  status_label: string;
  notes: string | null;
  issued_at: string | null;
  cancelled_at: string | null;
  cancel_reason: string | null;
  created_at: string;
  customer?: Named & { code?: string; billing_address?: string | null };
  purchase_order?: { id: string; number: string; customer_po_number?: string };
  delivery?: { id: string; number: string } | null;
  items?: SalesLine[];
  creator?: Named | null;
  issuer?: Named | null;
  credit_notes?: { id: string; number: string; credit_date: string; subtotal: string; tax_total: string; total: string; reason: string; creator?: Named | null }[];
  allocations?: { id: string; amount: string; payment?: { id: string; number: string; payment_date: string; method: string; bank_reference: string | null } }[];
  actions: { issue: boolean; cancel: boolean; credit_note: boolean; record_payment: boolean };
}

export interface Payment {
  id: string;
  number: string;
  customer_id: string;
  payment_date: string;
  method: string;
  amount: string;
  allocated_amount: string;
  bank_reference: string | null;
  cheque_no: string | null;
  bank_name: string | null;
  notes: string | null;
  status: string;
  created_at: string;
  customer?: Named & { code?: string };
  receiver?: Named;
  allocations?: { id: string; invoice_id: string; amount: string; invoice?: { id: string; number: string; invoice_date: string; total: string; paid_amount: string; credited_amount: string; status: string } }[];
}
