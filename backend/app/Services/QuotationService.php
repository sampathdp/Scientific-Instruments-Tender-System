<?php

namespace App\Services;

use App\Enums\PurchaseOrderStatus;
use App\Enums\QuotationStatus;
use App\Enums\TenderStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\CompanySetting;
use App\Models\PurchaseOrder;
use App\Models\Quotation;
use App\Models\QuotationRevision;
use App\Models\Tender;
use App\Support\Clock;
use App\Support\LineCalculator;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

class QuotationService
{
    public function __construct(
        private DocumentNumberService $numbers,
        private LineItemBuilder $lines,
        private ActivityLogger $audit,
        private NotificationService $notifications,
        private TenderService $tenders,
    ) {}

    private const HEADER_FIELDS = [
        'customer_id', 'tender_id', 'contact_id', 'quotation_date', 'submission_deadline', 'expiry_date',
        'salesperson_id', 'currency', 'discount_percent', 'terms', 'internal_notes',
    ];

    public function create(array $data): Quotation
    {
        return DB::transaction(function () use ($data) {
            $settings = CompanySetting::current();
            $header = Arr::only($data, self::HEADER_FIELDS);
            $header['quotation_date'] ??= Clock::today();
            $header['expiry_date'] ??= Clock::now()->addDays($settings->default_quotation_validity_days)->toDateString();
            $header['currency'] ??= $settings->currency;
            $header['terms'] ??= $settings->quotation_terms;
            $header['salesperson_id'] ??= Auth::id();
            $this->assertTenderMatchesCustomer($header);

            $quotation = new Quotation($header);
            $quotation->number = $this->numbers->next('quotation');
            $quotation->status = QuotationStatus::Draft;
            $quotation->created_by = Auth::id();
            $quotation->save();

            $this->syncItems($quotation, $data['items'] ?? []);
            $this->audit->log('created', 'quotations', $quotation, "Quotation {$quotation->number} created");

            return $quotation;
        });
    }

    public function update(Quotation $quotation, array $data): Quotation
    {
        if (! $quotation->status->isEditable()) {
            throw new BusinessRuleException('Only draft quotations can be edited. Create a revision instead.');
        }

        return DB::transaction(function () use ($quotation, $data) {
            $quotation->fill(Arr::only($data, self::HEADER_FIELDS));
            $this->assertTenderMatchesCustomer($quotation->only(['customer_id', 'tender_id']));
            $changes = $this->audit->diff($quotation);
            $quotation->save();
            if (array_key_exists('items', $data)) {
                $this->syncItems($quotation, $data['items']);
                $changes['items'] = 'replaced';
            }
            $this->audit->log('updated', 'quotations', $quotation, null, $changes);

            return $quotation;
        });
    }

    public function duplicate(Quotation $source): Quotation
    {
        return DB::transaction(function () use ($source) {
            $source->loadMissing('items');
            $copy = $source->replicate([
                'number', 'revision', 'status', 'approved_by', 'approved_at', 'submitted_at', 'status_reason',
                'created_at', 'updated_at', 'deleted_at',
            ]);
            $copy->number = $this->numbers->next('quotation');
            $copy->revision = 0;
            $copy->status = QuotationStatus::Draft;
            $copy->quotation_date = Clock::today();
            $copy->expiry_date = Clock::now()->addDays(CompanySetting::current()->default_quotation_validity_days)->toDateString();
            $copy->duplicated_from_id = $source->id;
            $copy->created_by = Auth::id();
            $copy->save();

            $items = $source->items->map(fn ($i) => [
                'item_type' => $i->item_type, 'product_id' => $i->product_id, 'service_id' => $i->service_id,
                'description' => $i->description, 'quantity' => $i->quantity, 'unit_price' => $i->unit_price,
                'discount_percent' => $i->discount_percent, 'tax_rate_id' => $i->tax_rate_id,
            ])->all();
            $this->syncItems($copy, $items);
            $this->audit->log('duplicated', 'quotations', $copy, "Duplicated from {$source->number}");

            return $copy;
        });
    }

    public function requestApproval(Quotation $quotation): Quotation
    {
        return DB::transaction(function () use ($quotation) {
            $quotation = $this->lock($quotation);
            if ($quotation->items()->count() === 0) {
                throw new BusinessRuleException('Add at least one line item before requesting approval.');
            }
            if ($quotation->expiry_date->toDateString() < Clock::today()) {
                throw new BusinessRuleException('The expiry date is in the past.');
            }
            $this->transition($quotation, QuotationStatus::PendingApproval);
            $quotation->save();
            $this->audit->log('approval_requested', 'quotations', $quotation, "Approval requested for {$quotation->displayNumber()}");
            $this->notifications->notify(
                $this->notifications->usersWithPermission('quotations.approve')->where('id', '!=', Auth::id()),
                'quotation_approval', 'Quotation awaiting approval',
                "{$quotation->displayNumber()} for {$quotation->customer->name} (LKR ".number_format((float) $quotation->total, 2).') needs approval.',
                "/quotations/{$quotation->id}", 'warning', "q-approval-{$quotation->id}-{$quotation->revision}"
            );

            return $quotation;
        });
    }

    /** Internal approval: releases the quotation to the customer and snapshots the submitted version. */
    public function approveAndSubmit(Quotation $quotation, ?string $note = null): Quotation
    {
        return DB::transaction(function () use ($quotation, $note) {
            $quotation = $this->lock($quotation);
            $this->transition($quotation, QuotationStatus::Submitted);
            $quotation->approved_by = Auth::id();
            $quotation->approved_at = now();
            $quotation->submitted_at = now();
            $quotation->status_reason = $note;
            $quotation->save();
            $this->snapshot($quotation, 'Submitted to customer');

            if ($quotation->tender_id) {
                $this->tenders->advanceIfAllowed($quotation->tender, TenderStatus::Submitted, "Quotation {$quotation->displayNumber()} submitted");
            }
            $this->audit->log('approved_submitted', 'quotations', $quotation, "{$quotation->displayNumber()} approved internally and submitted");
            $this->notifyOwner($quotation, 'Quotation approved', "{$quotation->displayNumber()} was approved and marked as submitted.");

            return $quotation;
        });
    }

    public function returnToDraft(Quotation $quotation, string $reason): Quotation
    {
        return DB::transaction(function () use ($quotation, $reason) {
            $quotation = $this->lock($quotation);
            $this->transition($quotation, QuotationStatus::Draft);
            $quotation->status_reason = $reason;
            $quotation->save();
            $this->audit->log('returned_to_draft', 'quotations', $quotation, $reason);
            $this->notifyOwner($quotation, 'Quotation returned', "{$quotation->displayNumber()} was returned to draft: {$reason}");

            return $quotation;
        });
    }

    public function markUnderEvaluation(Quotation $quotation): Quotation
    {
        return $this->simpleTransition($quotation, QuotationStatus::UnderEvaluation, 'under_evaluation');
    }

    /** Customer accepted / awarded. Unlocks conversion to a purchase order. */
    public function markApproved(Quotation $quotation, ?string $note = null): Quotation
    {
        return DB::transaction(function () use ($quotation, $note) {
            $quotation = $this->lock($quotation);
            $this->transition($quotation, QuotationStatus::Approved);
            $quotation->status_reason = $note;
            $quotation->save();
            if ($quotation->tender_id) {
                $tender = $quotation->tender;
                if ($tender->status === TenderStatus::Submitted) {
                    $this->tenders->advanceIfAllowed($tender, TenderStatus::UnderEvaluation, 'Auto');
                }
                $tender->awarded_value = $quotation->total;
                $this->tenders->advanceIfAllowed($tender, TenderStatus::Awarded, "Awarded via {$quotation->displayNumber()}");
            }
            $this->audit->log('approved', 'quotations', $quotation, "{$quotation->displayNumber()} approved by customer");
            $this->notifyOwner($quotation, 'Quotation won', "{$quotation->displayNumber()} was approved by {$quotation->customer->name}.", 'success');

            return $quotation;
        });
    }

    public function markRejected(Quotation $quotation, string $reason): Quotation
    {
        return $this->simpleTransition($quotation, QuotationStatus::Rejected, 'rejected', $reason);
    }

    public function cancel(Quotation $quotation, string $reason): Quotation
    {
        return $this->simpleTransition($quotation, QuotationStatus::Cancelled, 'cancelled', $reason);
    }

    public function expire(Quotation $quotation): Quotation
    {
        return $this->simpleTransition($quotation, QuotationStatus::Expired, 'expired', 'Validity period ended');
    }

    /** Freeze the current version in history and reopen the quotation as a new draft revision. */
    public function createRevision(Quotation $quotation, string $reason): Quotation
    {
        return DB::transaction(function () use ($quotation, $reason) {
            $quotation = $this->lock($quotation);
            if (! $quotation->status->canRevise()) {
                throw new BusinessRuleException("A revision cannot be created from status {$quotation->status->label()}.");
            }
            $this->snapshot($quotation, "Superseded: {$reason}");
            $quotation->revision += 1;
            $quotation->status = QuotationStatus::Draft;
            $quotation->status_reason = $reason;
            $quotation->approved_by = null;
            $quotation->approved_at = null;
            $quotation->submitted_at = null;
            $quotation->save();
            $this->audit->log('revised', 'quotations', $quotation, "Revision {$quotation->revision} created: {$reason}");

            return $quotation;
        });
    }

    public function convertToPurchaseOrder(Quotation $quotation, array $data): PurchaseOrder
    {
        return DB::transaction(function () use ($quotation, $data) {
            $quotation = $this->lock($quotation);
            if ($quotation->status !== QuotationStatus::Approved) {
                throw new BusinessRuleException('Only approved quotations can be converted to a purchase order.');
            }
            if (PurchaseOrder::withTrashed()->where('quotation_id', $quotation->id)->exists()) {
                throw new BusinessRuleException('This quotation has already been converted to a purchase order.');
            }
            $quotation->load('items', 'customer');

            $po = new PurchaseOrder([
                'customer_po_number' => $data['customer_po_number'],
                'customer_id' => $quotation->customer_id,
                'quotation_id' => $quotation->id,
                'tender_id' => $quotation->tender_id,
                'po_date' => $data['po_date'] ?? Clock::today(),
                'delivery_deadline' => $data['delivery_deadline'] ?? null,
                'payment_terms_days' => $data['payment_terms_days'] ?? $quotation->customer->payment_terms_days,
                'delivery_address' => $data['delivery_address'] ?? $quotation->customer->delivery_address,
                'notes' => $data['notes'] ?? null,
                'salesperson_id' => $quotation->salesperson_id,
                'discount_percent' => $quotation->discount_percent,
            ]);
            $po->number = $this->numbers->next('purchase_order');
            $po->status = PurchaseOrderStatus::Pending;
            $po->created_by = Auth::id();
            // Financial values transferred exactly as approved – no re-pricing.
            foreach (['subtotal', 'discount_total', 'tax_total', 'total', 'cost_total'] as $f) {
                $po->{$f} = $quotation->{$f};
            }
            $po->save();

            foreach ($quotation->items as $item) {
                $po->items()->create(Arr::except($item->getAttributes(), ['id', 'quotation_id', 'created_at', 'updated_at'])
                    + ['quotation_item_id' => $item->id]);
            }
            $po->statusHistory()->create(['to_status' => 'pending', 'note' => "Converted from {$quotation->displayNumber()}", 'changed_by' => Auth::id()]);

            $this->audit->log('converted', 'quotations', $quotation, "Converted to purchase order {$po->number}");
            $this->audit->log('created', 'purchase_orders', $po, "Created from quotation {$quotation->displayNumber()}");

            return $po;
        });
    }

    // ---------------------------------------------------------------------

    private function syncItems(Quotation $quotation, array $items): void
    {
        $rows = $this->lines->build($items, (string) ($quotation->discount_percent ?? '0'));
        $quotation->items()->delete();
        foreach ($rows as $row) {
            $quotation->items()->create($row);
        }
        $quotation->forceFill(Arr::except(LineCalculator::totals($rows), []))->save();
    }

    private function snapshot(Quotation $quotation, string $reason): void
    {
        $quotation->load('items', 'customer', 'tender');
        QuotationRevision::query()->updateOrCreate(
            ['quotation_id' => $quotation->id, 'revision' => $quotation->revision],
            [
                'status_at_snapshot' => $quotation->status->value,
                'total' => $quotation->total,
                'snapshot' => [
                    'header' => Arr::except($quotation->attributesToArray(), ['customer', 'tender', 'items']),
                    'customer' => $quotation->customer?->name,
                    'tender' => $quotation->tender?->reference_no,
                    'items' => $quotation->items->map->attributesToArray()->all(),
                ],
                'reason' => $reason,
                'created_by' => Auth::id(),
            ]
        );
    }

    private function simpleTransition(Quotation $quotation, QuotationStatus $to, string $action, ?string $reason = null): Quotation
    {
        return DB::transaction(function () use ($quotation, $to, $action, $reason) {
            $quotation = $this->lock($quotation);
            $this->transition($quotation, $to);
            $quotation->status_reason = $reason;
            $quotation->save();
            $this->audit->log($action, 'quotations', $quotation, $reason);

            return $quotation;
        });
    }

    private function transition(Quotation $quotation, QuotationStatus $to): void
    {
        $quotation->status->assertCanTransitionTo($to);
        $quotation->status = $to;
    }

    private function lock(Quotation $quotation): Quotation
    {
        return Quotation::query()->with('customer', 'tender')->lockForUpdate()->findOrFail($quotation->id);
    }

    private function assertTenderMatchesCustomer(array $header): void
    {
        if (! empty($header['tender_id'])) {
            $tender = Tender::find($header['tender_id']);
            if ($tender && $tender->customer_id !== ($header['customer_id'] ?? null)) {
                throw new BusinessRuleException('The selected tender belongs to a different institution.', ['tender_id' => ['Tender/customer mismatch.']]);
            }
        }
    }

    private function notifyOwner(Quotation $quotation, string $title, string $message, string $severity = 'info'): void
    {
        $owner = $quotation->salesperson_id ? \App\Models\User::find($quotation->salesperson_id) : null;
        if ($owner && $owner->id !== Auth::id()) {
            $this->notifications->notify([$owner], 'quotation_status', $title, $message, "/quotations/{$quotation->id}", $severity);
        }
    }
}
