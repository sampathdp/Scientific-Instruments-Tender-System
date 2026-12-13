<?php

namespace App\Services;

use App\Enums\DeliveryStatus;
use App\Enums\PurchaseOrderStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\EquipmentAllocation;
use App\Models\InventoryLocation;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderItem;
use App\Support\Clock;
use App\Support\LineCalculator;
use App\Support\Money;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

class PurchaseOrderService
{
    public function __construct(
        private DocumentNumberService $numbers,
        private LineItemBuilder $lines,
        private ActivityLogger $audit,
        private InventoryService $inventory,
    ) {}

    /** Direct PO (not originating from a quotation). */
    public function create(array $data): PurchaseOrder
    {
        return DB::transaction(function () use ($data) {
            $po = new PurchaseOrder(Arr::only($data, [
                'customer_po_number', 'customer_id', 'tender_id', 'po_date', 'delivery_deadline',
                'payment_terms_days', 'delivery_address', 'notes', 'salesperson_id', 'discount_percent',
            ]));
            $po->po_date ??= Clock::today();
            $po->number = $this->numbers->next('purchase_order');
            $po->status = PurchaseOrderStatus::Pending;
            $po->created_by = Auth::id();
            $po->salesperson_id ??= Auth::id();
            $po->save();

            $rows = $this->lines->build($data['items'], (string) ($po->discount_percent ?? '0'));
            foreach ($rows as $row) {
                $po->items()->create($row);
            }
            $po->forceFill(LineCalculator::totals($rows))->save();
            $po->statusHistory()->create(['to_status' => 'pending', 'note' => 'Created', 'changed_by' => Auth::id()]);
            $this->audit->log('created', 'purchase_orders', $po, "Purchase order {$po->number} created");

            return $po;
        });
    }

    public function update(PurchaseOrder $po, array $data): PurchaseOrder
    {
        if (! in_array($po->status, [PurchaseOrderStatus::Pending, PurchaseOrderStatus::Confirmed, PurchaseOrderStatus::Processing], true)) {
            throw new BusinessRuleException('This purchase order can no longer be edited.');
        }
        $po->fill(Arr::only($data, ['delivery_deadline', 'payment_terms_days', 'delivery_address', 'notes', 'customer_po_number']));
        $changes = $this->audit->diff($po);
        $po->save();
        $this->audit->log('updated', 'purchase_orders', $po, null, $changes);

        return $po;
    }

    public function changeStatus(PurchaseOrder $po, PurchaseOrderStatus $to, ?string $note = null): PurchaseOrder
    {
        return DB::transaction(function () use ($po, $to, $note) {
            $po = PurchaseOrder::query()->lockForUpdate()->findOrFail($po->id);
            $from = $po->status;
            $from->assertCanTransitionTo($to);

            if ($to === PurchaseOrderStatus::Cancelled) {
                $active = $po->deliveries()->whereNotIn('status', [DeliveryStatus::Pending->value, DeliveryStatus::Scheduled->value])->exists();
                if ($active || $po->invoices()->whereNot('status', 'cancelled')->exists()) {
                    throw new BusinessRuleException('A purchase order with dispatched deliveries or invoices cannot be cancelled.');
                }
                $this->releaseAllocations($po);
            }
            if ($to === PurchaseOrderStatus::Completed) {
                $this->assertFulfilled($po);
                $po->completed_at = now();
            }
            if ($to === PurchaseOrderStatus::Confirmed) {
                $po->confirmed_at = now();
            }

            $po->status = $to;
            $po->save();
            $po->statusHistory()->create(['from_status' => $from->value, 'to_status' => $to->value, 'note' => $note, 'changed_by' => Auth::id()]);
            $this->audit->log('status_changed', 'purchase_orders', $po, $note, ['status' => ['old' => $from->value, 'new' => $to->value]]);

            return $po;
        });
    }

    /**
     * Recompute delivered quantities from confirmed deliveries and derive the fulfilment status.
     * A PO is only Fully Delivered when every line (goods and services) is fulfilled.
     */
    public function refreshFulfilment(PurchaseOrder $po): void
    {
        $po = PurchaseOrder::query()->with('items')->lockForUpdate()->findOrFail($po->id);
        $deliveredStates = [DeliveryStatus::Delivered, DeliveryStatus::PartiallyDelivered, DeliveryStatus::InstallationPending, DeliveryStatus::InstallationCompleted, DeliveryStatus::Completed];

        $delivered = DB::table('delivery_items')
            ->join('deliveries', 'deliveries.id', '=', 'delivery_items.delivery_id')
            ->where('deliveries.purchase_order_id', $po->id)
            ->whereIn('deliveries.status', array_map(fn ($s) => $s->value, $deliveredStates))
            ->groupBy('delivery_items.purchase_order_item_id')
            ->selectRaw('delivery_items.purchase_order_item_id as id, SUM(COALESCE(delivery_items.delivered_quantity, delivery_items.quantity)) as qty')
            ->pluck('qty', 'id');

        $any = false;
        $all = true;
        foreach ($po->items as $item) {
            $qty = Money::of((string) ($delivered[$item->id] ?? '0'));
            $item->delivered_quantity = $qty;
            $item->save();
            $any = $any || Money::cmp($qty, '0') > 0;
            $all = $all && Money::cmp($qty, (string) $item->quantity) >= 0;
        }

        if (in_array($po->status, [PurchaseOrderStatus::Cancelled, PurchaseOrderStatus::Completed], true)) {
            return;
        }
        $target = $all ? PurchaseOrderStatus::FullyDelivered : ($any ? PurchaseOrderStatus::PartiallyDelivered : null);
        if ($target && $target !== $po->status) {
            $from = $po->status;
            $po->status = $target;
            $po->save();
            $po->statusHistory()->create(['from_status' => $from->value, 'to_status' => $target->value, 'note' => 'Updated from delivery records', 'changed_by' => Auth::id()]);
            $this->audit->log('status_changed', 'purchase_orders', $po, 'Delivery progress', ['status' => ['old' => $from->value, 'new' => $target->value]]);
        }
    }

    /** Quantity still deliverable for a line: ordered + approved adjustments − quantity on all non-reversed deliveries. */
    public function remainingToDeliver(PurchaseOrderItem $item, ?string $excludeDeliveryId = null): string
    {
        $committed = DB::table('delivery_items')
            ->join('deliveries', 'deliveries.id', '=', 'delivery_items.delivery_id')
            ->where('delivery_items.purchase_order_item_id', $item->id)
            ->when($excludeDeliveryId, fn ($q) => $q->where('deliveries.id', '!=', $excludeDeliveryId))
            ->sum(DB::raw('COALESCE(delivery_items.delivered_quantity, delivery_items.quantity)'));
        $adjust = $item->adjustments()->sum('additional_quantity');

        return Money::sub(Money::add((string) $item->quantity, (string) $adjust), Money::of((string) $committed));
    }

    public function allocate(PurchaseOrder $po, PurchaseOrderItem $item, InventoryLocation $location, string $quantity, ?string $notes): EquipmentAllocation
    {
        return DB::transaction(function () use ($po, $item, $location, $quantity, $notes) {
            if ($item->purchase_order_id !== $po->id || $item->item_type !== 'product') {
                throw new BusinessRuleException('Only product lines of this purchase order can be allocated.');
            }
            if (! $po->status->acceptsDeliveries()) {
                throw new BusinessRuleException('Stock can only be allocated to confirmed purchase orders.');
            }
            $product = $item->product;
            $available = $this->inventory->available($product, $location);
            if (Money::cmp($quantity, $available) > 0) {
                throw new BusinessRuleException("Only {$available} {$product->unit} available to allocate at {$location->name}.");
            }
            $alreadyAllocated = EquipmentAllocation::where('purchase_order_item_id', $item->id)
                ->where('status', 'allocated')->sum(DB::raw('quantity - fulfilled_quantity'));
            $open = Money::sub($this->remainingToDeliver($item), Money::of((string) $alreadyAllocated));
            if (Money::cmp($quantity, $open) > 0) {
                throw new BusinessRuleException("Allocation exceeds the undelivered quantity ({$open}).");
            }
            $this->inventory->changeAllocated($product, $location, $quantity);
            $allocation = EquipmentAllocation::create([
                'product_id' => $product->id, 'location_id' => $location->id, 'purchase_order_id' => $po->id,
                'purchase_order_item_id' => $item->id, 'customer_id' => $po->customer_id, 'quantity' => $quantity,
                'status' => 'allocated', 'notes' => $notes, 'created_by' => Auth::id(),
            ]);
            $this->audit->log('allocated', 'inventory', $po, "Allocated {$quantity} × {$product->sku} to {$po->number}");

            return $allocation;
        });
    }

    public function releaseAllocations(PurchaseOrder $po): void
    {
        $allocations = EquipmentAllocation::query()->with('product', 'location')->where('purchase_order_id', $po->id)->where('status', 'allocated')->get();
        foreach ($allocations as $a) {
            $open = Money::sub((string) $a->quantity, (string) $a->fulfilled_quantity);
            $this->inventory->changeAllocated($a->product, $a->location, bcmul($open, '-1', 2));
            $a->update(['status' => 'released']);
        }
    }

    private function assertFulfilled(PurchaseOrder $po): void
    {
        foreach ($po->items()->get() as $item) {
            if (Money::cmp((string) $item->delivered_quantity, (string) $item->quantity) < 0) {
                throw new BusinessRuleException("Line {$item->item_code} is not fully delivered.");
            }
        }
    }
}
