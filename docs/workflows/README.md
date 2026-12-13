# Business workflows

Status changes happen only through explicit actions; each status enum defines its allowed transitions, and every
transition is written to the activity log.

## Sales: tender → quotation → customer PO

```mermaid
stateDiagram-v2
  [*] --> draft
  draft --> pending_approval: request approval
  pending_approval --> submitted: manager approves
  pending_approval --> draft: returned
  submitted --> under_evaluation
  submitted --> approved: customer award recorded
  under_evaluation --> approved
  submitted --> rejected
  under_evaluation --> rejected
  submitted --> expired: validity date passed (scanner)
  approved --> [*]: convert to customer PO (once)
```

* Tenders: `identified → preparing → submitted → under_evaluation → awarded | lost` (or `cancelled`); closing-date
  alerts are raised `tender_deadline_days` before the deadline.
* Only **draft** quotations are editable; after submission a **revision** snapshots the current version
  (`quotation_revisions`) and returns the quotation to draft with revision + 1.
* *Duplicate* creates a new draft from any quotation. *Convert* is allowed only for approved quotations and only
  once (unique `quotation_id` on `purchase_orders`, checked under a row lock).

## Customer PO fulfilment

`pending → confirmed → processing → partially_delivered → fully_delivered → completed` (or `cancelled` before
anything has been dispatched or invoiced). Delivery statuses on the PO are set automatically from confirmed
deliveries.

* **Allocation** (optional) reserves stock for a confirmed PO; available = on hand − allocated.
* **Delivery note**: choose quantities ≤ remaining per line → *Schedule* → *Dispatch* issues stock (serial numbers
  required for serialised items, batch optional) → *Confirm delivery* records what the customer received; any
  shortfall is returned to stock and stays open on the PO → installation can be scheduled and completed →
  *Close*. Several partial deliveries per PO are supported.

## Invoicing and payments

* Invoices are created from a PO (defaulting to delivered, not-yet-invoiced quantities) or from a confirmed delivery.
  Several partial invoices per PO are supported; invoiced quantity can never exceed ordered quantity.
* `draft → issued` (immutable from here) `→ partially_paid → paid`; issued/partially-paid invoices past their due
  date become `overdue` (scanner). Draft invoices can be cancelled; issued invoices with payments or credit notes
  cannot — raise a credit note instead.
* Credit notes reduce the outstanding balance (amount ≤ outstanding) and are numbered `CN-YYYY-NNNN`.
* Payments: one payment can settle several invoices of the same customer; partial and multiple payments per invoice
  are supported; receipts are printable as PDF.

## Purchasing (procure-to-pay)

```mermaid
flowchart LR
  PR[Purchase request<br/>open → quoting → ordered] --> SQ[Supplier quotations<br/>received → accepted / rejected]
  SQ -->|comparison: best unit price per item| SPO[Supplier PO<br/>draft → issued]
  SPO --> GRN[Goods receipt<br/>partial allowed]
  GRN -->|stock in, weighted average cost| INV[(Inventory)]
  SPO --> SI[Supplier invoice<br/>≤ PO value, unique number per supplier]
  SI --> SP[Supplier payment<br/>≤ outstanding]
```

* Receiving more than ordered, receiving against a draft/cancelled PO, or receiving a serialised item without one
  unique serial per unit is refused.
* Supplier PO: `draft → issued → partially_received → received → closed` (or `cancelled` before receipt).

## Inventory

Every quantity change is a row in `stock_movements` (`receipt`, `issue`, `return`, `adjustment_in`,
`adjustment_out`) with unit cost, reference and running balance. Manual adjustments require a reason and cannot
take stock below zero (unless negative stock is allowed in Settings). Low-stock notifications fire when on-hand
quantity reaches the product's minimum level.

## Notifications

The hourly `medicore:scan` command (and the seeder) raises de-duplicated in-app notifications according to the
rules in *Settings → Notification rules*: quotation submission deadlines and expiry, tender closing dates, customer
delivery deadlines, low stock, overdue invoices; approval requests and payments received are raised immediately by
the corresponding actions.

See also [profit definitions](profitability.md).
