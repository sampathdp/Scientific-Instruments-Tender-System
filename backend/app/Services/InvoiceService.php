<?php

namespace App\Services;

use App\Enums\InvoiceStatus;
use App\Enums\PurchaseOrderStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\CreditNote;
use App\Models\Delivery;
use App\Models\Invoice;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderItem;
use App\Support\Clock;
use App\Support\LineCalculator;
use App\Support\Money;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

/**
 * Customer invoicing. Issued invoices are immutable: corrections go through credit notes.
 * Invoiced quantities are reserved on PO lines when the draft is created so a line can never be billed twice.
 */
class InvoiceService
{
    public function __construct(
        private DocumentNumberService $numbers,
        private ActivityLogger $audit,
        private NotificationService $notifications,
    ) {}

    public function createFromPurchaseOrder(PurchaseOrder $po, array $data): Invoice
    {
        return DB::transaction(function () use ($po, $data) {
            $po = PurchaseOrder::query()->with('items')->lockForUpdate()->findOrFail($po->id);
            if (in_array($po->status, [PurchaseOrderStatus::Pending, PurchaseOrderStatus::Cancelled], true)) {
                throw new BusinessRuleException("Invoices cannot be raised for a purchase order in status {$po->status->label()}.");
            }

            $requested = $data['items'] ?? [];
            $delivery = null;
            if (! empty($data['delivery_id'])) {
                $delivery = Delivery::with('items')->where('purchase_order_id', $po->id)->findOrFail($data['delivery_id']);
                if (! in_array($delivery->status->value, ['delivered', 'partially_delivered', 'installation_pending', 'installation_completed', 'completed'], true)) {
                    throw new BusinessRuleException('Only confirmed deliveries can be invoiced.');
                }
                if (! $requested) {
                    $requested = $delivery->items->map(fn ($di) => [
                        'purchase_order_item_id' => $di->purchase_order_item_id,
                        'quantity' => (string) ($di->delivered_quantity ?? $di->quantity),
                    ])->all();
                }
            }
            if (! $requested) {
                // Default: everything not yet invoiced.
                $requested = $po->items->map(fn ($i) => ['purchase_order_item_id' => $i->id, 'quantity' => Money::sub((string) $i->quantity, (string) $i->invoiced_quantity)])->all();
            }

            $rows = [];
            foreach (array_values($requested) as $i => $req) {
                /** @var PurchaseOrderItem|null $poItem */
                $poItem = $po->items->firstWhere('id', $req['purchase_order_item_id']);
                if (! $poItem) {
                    throw new BusinessRuleException('An invoice line does not belong to this purchase order.', ["items.$i" => ['Invalid line.']]);
                }
                $qty = Money::of((string) $req['quantity']);
                $uninvoiced = Money::sub((string) $poItem->quantity, (string) $poItem->invoiced_quantity);
                if (Money::cmp($qty, $uninvoiced) > 0) {
                    if ($delivery && Money::cmp($uninvoiced, '0') > 0) {
                        $qty = $uninvoiced;
                    } else {
                        throw new BusinessRuleException("Quantity for {$poItem->item_code} exceeds the uninvoiced quantity ({$uninvoiced}).", ["items.$i.quantity" => ["Max {$uninvoiced}."]]);
                    }
                }
                if (Money::cmp($qty, '0') <= 0) {
                    continue;
                }
                $row = [
                    'purchase_order_item_id' => $poItem->id,
                    'item_type' => $poItem->item_type,
                    'product_id' => $poItem->product_id,
                    'service_id' => $poItem->service_id,
                    'item_code' => $poItem->item_code,
                    'description' => $poItem->description,
                    'quantity' => $qty,
                    'unit' => $poItem->unit,
                    'unit_price' => (string) $poItem->unit_price,
                    'discount_percent' => (string) $poItem->discount_percent,
                    'tax_rate' => (string) $poItem->tax_rate,
                    'unit_cost' => $this->actualUnitCost($poItem),
                    'sort_order' => $i,
                ];
                $rows[] = $row + LineCalculator::line($row, (string) $po->discount_percent);
                $poItem->invoiced_quantity = Money::add((string) $poItem->invoiced_quantity, $qty);
                $poItem->save();
            }
            if (! $rows) {
                throw new BusinessRuleException('Nothing left to invoice on this purchase order.');
            }

            $invoiceDate = $data['invoice_date'] ?? Clock::today();
            $terms = (int) ($data['payment_terms_days'] ?? $po->payment_terms_days);
            $invoice = new Invoice([
                'customer_id' => $po->customer_id,
                'purchase_order_id' => $po->id,
                'delivery_id' => $delivery?->id,
                'invoice_date' => $invoiceDate,
                'payment_terms_days' => $terms,
                'due_date' => $data['due_date'] ?? CarbonImmutable::parse($invoiceDate)->addDays($terms)->toDateString(),
                'discount_percent' => $po->discount_percent,
                'notes' => $data['notes'] ?? null,
            ]);
            $invoice->number = $this->numbers->next('invoice');
            $invoice->status = InvoiceStatus::Draft;
            $invoice->created_by = Auth::id();
            $invoice->forceFill(LineCalculator::totals($rows));
            $invoice->save();
            foreach ($rows as $row) {
                $invoice->items()->create($row);
            }
            $this->audit->log('created', 'invoices', $invoice, "Draft invoice {$invoice->number} created from {$po->number}");

            return $invoice;
        });
    }

    public function issue(Invoice $invoice): Invoice
    {
        return DB::transaction(function () use ($invoice) {
            $invoice = Invoice::query()->lockForUpdate()->findOrFail($invoice->id);
            $invoice->status->assertCanTransitionTo(InvoiceStatus::Issued);
            $invoice->status = InvoiceStatus::Issued;
            $invoice->issued_at = now();
            $invoice->issued_by = Auth::id();
            $invoice->save();
            $this->refreshStatus($invoice);
            $this->audit->log('issued', 'invoices', $invoice, "Invoice {$invoice->number} issued for LKR {$invoice->total}");

            return $invoice;
        });
    }

    public function cancel(Invoice $invoice, string $reason): Invoice
    {
        return DB::transaction(function () use ($invoice, $reason) {
            $invoice = Invoice::query()->with('items')->lockForUpdate()->findOrFail($invoice->id);
            $invoice->status->assertCanTransitionTo(InvoiceStatus::Cancelled);
            if (Money::cmp((string) $invoice->paid_amount, '0') > 0 || Money::cmp((string) $invoice->credited_amount, '0') > 0) {
                throw new BusinessRuleException('Invoices with payments or credit notes cannot be cancelled. Raise a credit note instead.');
            }
            foreach ($invoice->items as $item) {
                if ($item->purchase_order_item_id) {
                    $poItem = PurchaseOrderItem::lockForUpdate()->find($item->purchase_order_item_id);
                    $poItem->invoiced_quantity = Money::max(Money::sub((string) $poItem->invoiced_quantity, (string) $item->quantity), '0');
                    $poItem->save();
                }
            }
            $invoice->status = InvoiceStatus::Cancelled;
            $invoice->cancelled_at = now();
            $invoice->cancel_reason = $reason;
            $invoice->save();
            $this->audit->log('cancelled', 'invoices', $invoice, $reason);

            return $invoice;
        });
    }

    public function creditNote(Invoice $invoice, array $data): CreditNote
    {
        return DB::transaction(function () use ($invoice, $data) {
            $invoice = Invoice::query()->lockForUpdate()->findOrFail($invoice->id);
            if (! $invoice->status->isOpen()) {
                throw new BusinessRuleException('Credit notes can only be raised against issued, unpaid balances.');
            }
            $amount = Money::of((string) $data['amount']);
            if (Money::cmp($amount, '0') <= 0 || Money::cmp($amount, $invoice->outstanding()) > 0) {
                throw new BusinessRuleException('Credit amount must be positive and not exceed the outstanding balance ('.$invoice->outstanding().').', ['amount' => ['Invalid credit amount.']]);
            }
            // Tax portion in the same proportion as the invoice.
            $tax = Money::isZero((string) $invoice->total) ? '0.00'
                : Money::round(bcdiv(bcmul($amount, (string) $invoice->tax_total, 8), (string) $invoice->total, 8));
            $note = CreditNote::create([
                'number' => $this->numbers->next('credit_note'),
                'invoice_id' => $invoice->id,
                'customer_id' => $invoice->customer_id,
                'credit_date' => $data['credit_date'] ?? Clock::today(),
                'reason' => $data['reason'],
                'subtotal' => Money::sub($amount, $tax),
                'tax_total' => $tax,
                'total' => $amount,
                'created_by' => Auth::id(),
            ]);
            $invoice->credited_amount = Money::add((string) $invoice->credited_amount, $amount);
            $invoice->save();
            $this->refreshStatus($invoice);
            $this->audit->log('credit_note', 'invoices', $invoice, "Credit note {$note->number} for {$amount}: {$data['reason']}");

            return $note;
        });
    }

    /** Derives Issued / Partially Paid / Paid / Overdue from balances and due date. */
    public function refreshStatus(Invoice $invoice): void
    {
        if (in_array($invoice->status, [InvoiceStatus::Draft, InvoiceStatus::Cancelled], true)) {
            return;
        }
        $outstanding = $invoice->outstanding();
        $settled = Money::add((string) $invoice->paid_amount, (string) $invoice->credited_amount);
        $overdue = $invoice->due_date->toDateString() < Clock::today();

        $status = match (true) {
            Money::cmp($outstanding, '0') <= 0 => InvoiceStatus::Paid,
            $overdue => InvoiceStatus::Overdue,
            Money::cmp($settled, '0') > 0 => InvoiceStatus::PartiallyPaid,
            default => InvoiceStatus::Issued,
        };
        if ($status !== $invoice->status) {
            $invoice->status = $status;
            $invoice->save();
        }
    }

    /**
     * Cost basis for profitability: weighted average cost of the goods actually issued on deliveries
     * for this PO line; falls back to the cost captured on the PO line (catalogue cost at quotation time).
     */
    private function actualUnitCost(PurchaseOrderItem $poItem): string
    {
        if ($poItem->item_type === 'product') {
            $row = DB::table('delivery_items')->where('purchase_order_item_id', $poItem->id)
                ->selectRaw('SUM(COALESCE(delivered_quantity, quantity) * unit_cost) as value, SUM(COALESCE(delivered_quantity, quantity)) as qty')->first();
            if ($row && $row->qty > 0) {
                return Money::round(bcdiv((string) $row->value, (string) $row->qty, 6));
            }
        }

        return (string) $poItem->unit_cost;
    }

    /** Scheduled: flag open invoices past due date. Returns number updated. */
    public function markOverdue(): int
    {
        $count = 0;
        Invoice::query()->whereIn('status', [InvoiceStatus::Issued->value, InvoiceStatus::PartiallyPaid->value])
            ->where('due_date', '<', Clock::today())
            ->each(function (Invoice $inv) use (&$count) {
                DB::transaction(function () use ($inv, &$count) {
                    $locked = Invoice::query()->lockForUpdate()->findOrFail($inv->id);
                    $before = $locked->status;
                    $this->refreshStatus($locked);
                    if ($locked->status !== $before) {
                        $count++;
                    }
                });
            });

        return $count;
    }
}
