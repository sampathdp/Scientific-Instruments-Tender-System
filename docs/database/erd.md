# Database

MySQL 8.4 (utf8mb4). Primary keys are ULIDs except for lookup tables (`roles`, `permissions`,
`company_settings`, `document_sequences`). Money columns are `DECIMAL(15,2)`, quantities `DECIMAL(12,2)`,
tax rates `DECIMAL(6,3)`. Line items snapshot description, unit, price, discount and tax rate so later master-data
changes never alter issued documents. Migrations live in `backend/database/migrations`.

## Entity relationships

```mermaid
erDiagram
  roles ||--o{ users : has
  roles }o--o{ permissions : role_permissions
  users ||--o{ activity_logs : performs
  users ||--o{ notifications : receives

  customers ||--o{ customer_contacts : has
  customers ||--o{ customer_addresses : has
  customers ||--o{ tenders : issues
  customers ||--o{ quotations : receives
  tenders ||--o{ quotations : "answered by"
  quotations ||--o{ quotation_items : contains
  quotations ||--o{ quotation_revisions : "snapshots"
  quotations ||--o| purchase_orders : "converted to"
  customers ||--o{ purchase_orders : places
  purchase_orders ||--o{ purchase_order_items : contains
  purchase_orders ||--o{ purchase_order_status_history : logs

  purchase_orders ||--o{ deliveries : "fulfilled by"
  deliveries ||--o{ delivery_items : contains
  deliveries ||--o{ delivery_adjustments : "shortfalls"
  deliveries ||--o{ installations : requires
  purchase_orders ||--o{ invoices : billed
  invoices ||--o{ invoice_items : contains
  invoices ||--o{ credit_notes : "corrected by"
  customers ||--o{ payments : makes
  payments ||--o{ payment_allocations : "allocated in"
  invoices ||--o{ payment_allocations : "settled by"

  purchase_orders ||--o{ purchase_requests : "back-to-back"
  purchase_requests ||--o{ purchase_request_items : contains
  purchase_requests ||--o{ supplier_quotations : "quoted by"
  suppliers ||--o{ supplier_quotations : sends
  supplier_quotations ||--o{ supplier_quotation_items : contains
  suppliers ||--o{ supplier_purchase_orders : receives
  supplier_quotations ||--o| supplier_purchase_orders : "ordered as"
  supplier_purchase_orders ||--o{ supplier_purchase_order_items : contains
  supplier_purchase_orders ||--o{ goods_receipts : "received in"
  goods_receipts ||--o{ goods_receipt_items : contains
  supplier_purchase_orders ||--o{ supplier_invoices : "invoiced by"
  supplier_invoices ||--o{ supplier_payments : "paid by"

  product_categories ||--o{ products : groups
  tax_rates ||--o{ products : "default tax"
  tax_rates ||--o{ services : "default tax"
  products ||--o{ stock_levels : "per location"
  inventory_locations ||--o{ stock_levels : holds
  products ||--o{ stock_movements : ledger
  products ||--o{ equipment_serials : "serialised units"
  goods_receipt_items ||--o{ equipment_serials : "received as"
  products ||--o{ equipment_allocations : "reserved for"
  purchase_orders ||--o{ equipment_allocations : reserves
```

Polymorphic tables (`attachments`, `activity_logs`, `stock_movements.source`) use a morph map with short aliases
(`quotation`, `invoice`, `delivery_item`, …) instead of PHP class names.

## Tables

| Area | Tables |
|---|---|
| Security & audit | `users`, `roles`, `permissions`, `role_permissions`, `sessions`, `password_reset_tokens`, `activity_logs`, `notifications` |
| Configuration | `company_settings` (company profile, terms, notification rules, negative-stock switch), `tax_rates`, `document_sequences` |
| Master data | `customers`, `customer_contacts`, `customer_addresses`, `suppliers`, `product_categories`, `products`, `services`, `inventory_locations` |
| Sales | `tenders`, `quotations`, `quotation_items`, `quotation_revisions`, `purchase_orders`, `purchase_order_items`, `purchase_order_status_history` |
| Purchasing | `purchase_requests`, `purchase_request_items`, `supplier_quotations`, `supplier_quotation_items`, `supplier_purchase_orders`, `supplier_purchase_order_items`, `goods_receipts`, `goods_receipt_items`, `supplier_invoices`, `supplier_payments` |
| Inventory | `stock_levels` (on hand + allocated per product/location), `stock_movements` (immutable ledger with unit cost and running balance), `equipment_serials`, `equipment_allocations` |
| Logistics | `deliveries`, `delivery_items`, `delivery_adjustments`, `installations` |
| Finance | `invoices`, `invoice_items`, `credit_notes`, `payments`, `payment_allocations` |
| Files | `attachments` (private disk, downloaded through an authorised endpoint) |
| Framework | `cache`, `cache_locks`, `jobs`, `job_batches`, `failed_jobs` |

## Integrity rules enforced in the schema

* Unique document numbers per table; unique `(supplier_id, supplier_invoice_number)`; unique
  `(supplier_id, method, reference)` for supplier payments; unique serial number per product.
* Foreign keys use `restrict` for master data referenced by financial documents (customers, products, suppliers),
  `cascade` only from a document to its own lines.
* Master data is soft-deleted (deactivated) so historical documents keep their references.
