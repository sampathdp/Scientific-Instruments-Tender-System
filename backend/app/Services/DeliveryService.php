<?php

namespace App\Services;

use App\Enums\DeliveryStatus;
use App\Exceptions\BusinessRuleException;
use App\Models\Delivery;
use App\Models\DeliveryAdjustment;
use App\Models\EquipmentAllocation;
use App\Models\EquipmentSerial;
use App\Models\Installation;
use App\Models\InventoryLocation;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderItem;
use App\Support\Clock;
use App\Support\Money;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

/**
 * Customer deliveries against purchase orders.
 * pending/scheduled → (dispatch: stock issued) in_transit → (confirm) delivered | partially_delivered
 * → [installation_pending → installation_completed] → completed.
 */
class DeliveryService
{
    public function __construct(
        private DocumentNumberService $numbers,
        private ActivityLogger $audit,
        private InventoryService $inventory,
        private PurchaseOrderService $purchaseOrders,
    ) {}

    public function create(PurchaseOrder $po, array $data): Delivery
    {
        return DB::transaction(function () use ($po, $data) {
            $po = PurchaseOrder::query()->with('items.product')->lockForUpdate()->findOrFail($po->id);
            if (! $po->status->acceptsDeliveries()) {
                throw new BusinessRuleException("Deliveries cannot be created for a purchase order in status {$po->status->label()}. Confirm the PO first.");
            }
            $lines = collect($data['items'])->filter(fn ($l) => Money::cmp((string) $l['quantity'], '0') > 0)->values();
            if ($lines->isEmpty()) {
                throw new BusinessRuleException('Enter a quantity for at least one line.', ['items' => ['No quantities entered.']]);
            }

            $delivery = Delivery::create(Arr::only($data, [
                'scheduled_date', 'delivery_address', 'recipient_name', 'recipient_designation', 'recipient_phone',
                'vehicle_no', 'driver_name', 'requires_installation', 'notes',
            ]) + [
                'number' => $this->numbers->next('delivery'),
                'purchase_order_id' => $po->id,
                'customer_id' => $po->customer_id,
                'location_id' => $data['location_id'] ?? InventoryLocation::default()->id,
                'delivery_address' => $data['delivery_address'] ?? $po->delivery_address,
                'status' => ! empty($data['scheduled_date']) ? DeliveryStatus::Scheduled : DeliveryStatus::Pending,
                'created_by' => Auth::id(),
            ]);

            foreach ($lines as $i => $line) {
                /** @var PurchaseOrderItem|null $poItem */
                $poItem = $po->items->firstWhere('id', $line['purchase_order_item_id']);
                if (! $poItem) {
                    throw new BusinessRuleException('A delivery line does not belong to this purchase order.', ["items.$i" => ['Invalid line.']]);
                }
                $qty = Money::of((string) $line['quantity']);
                $remaining = $this->purchaseOrders->remainingToDeliver($poItem);
                if (Money::cmp($qty, $remaining) > 0) {
                    throw new BusinessRuleException(
                        "Delivery quantity for {$poItem->item_code} ({$qty}) exceeds the remaining quantity ({$remaining}). An authorised delivery adjustment is required.",
                        ["items.$i.quantity" => ["Max {$remaining}."]]
                    );
                }
                $delivery->items()->create([
                    'purchase_order_item_id' => $poItem->id,
                    'item_type' => $poItem->item_type,
                    'product_id' => $poItem->product_id,
                    'service_id' => $poItem->service_id,
                    'description' => $poItem->description,
                    'quantity' => $qty,
                    'unit_cost' => $poItem->product?->effectiveCost() ?? $poItem->unit_cost,
                    'batch_number' => $line['batch_number'] ?? null,
                ]);
            }

            if (in_array($po->status->value, ['confirmed'], true)) {
                $this->purchaseOrders->changeStatus($po, \App\Enums\PurchaseOrderStatus::Processing, "Delivery {$delivery->number} created");
            }
            $this->audit->log('created', 'deliveries', $delivery, "Delivery {$delivery->number} created for {$po->number}");

            return $delivery;
        });
    }

    public function schedule(Delivery $delivery, string $date): Delivery
    {
        return DB::transaction(function () use ($delivery, $date) {
            $delivery = Delivery::lockForUpdate()->findOrFail($delivery->id);
            if ($delivery->status !== DeliveryStatus::Scheduled) {
                $delivery->status->assertCanTransitionTo(DeliveryStatus::Scheduled);
            }
            $delivery->status = DeliveryStatus::Scheduled;
            $delivery->scheduled_date = $date;
            $delivery->save();
            $this->audit->log('scheduled', 'deliveries', $delivery, "Scheduled for {$date}");

            return $delivery;
        });
    }

    /** Goods leave the warehouse: stock is issued through the ledger and serial numbers are assigned. */
    public function dispatch(Delivery $delivery, array $data): Delivery
    {
        return DB::transaction(function () use ($delivery, $data) {
            $delivery = Delivery::query()->with('items.product', 'location', 'purchaseOrder')->lockForUpdate()->findOrFail($delivery->id);
            $delivery->status->assertCanTransitionTo(DeliveryStatus::InTransit);
            if ($delivery->stock_issued) {
                throw new BusinessRuleException('Stock has already been issued for this delivery.');
            }
            $serialInput = collect($data['serials'] ?? [])->keyBy('delivery_item_id');

            foreach ($delivery->items as $item) {
                if ($item->item_type !== 'product') {
                    continue;
                }
                $product = $item->product;
                $item->unit_cost = $product->effectiveCost(); // actual cost of goods issued
                $item->save();
                $this->inventory->issue($product, $delivery->location, (string) $item->quantity, $item, $delivery->number, "Delivery to {$delivery->purchaseOrder->number}");

                $this->consumeAllocation($item->purchase_order_item_id, $delivery->location, (string) $item->quantity);

                if ($product->is_serialized) {
                    $serials = array_values(array_filter(array_map('trim', $serialInput->get($item->id)['serial_numbers'] ?? [])));
                    if (bccomp((string) count($serials), (string) $item->quantity, 2) !== 0) {
                        throw new BusinessRuleException("Select exactly ".(int) $item->quantity." serial number(s) for {$product->sku}.", ['serials' => ["Serials required for {$product->sku}."]]);
                    }
                    $found = EquipmentSerial::query()->where('product_id', $product->id)->whereIn('serial_number', $serials)
                        ->where('location_id', $delivery->location_id)->whereIn('status', ['in_stock', 'allocated'])->lockForUpdate()->get();
                    if ($found->count() !== count($serials)) {
                        throw new BusinessRuleException("One or more serial numbers for {$product->sku} are not available in stock at {$delivery->location->name}.");
                    }
                    EquipmentSerial::query()->whereIn('id', $found->pluck('id'))->update([
                        'status' => 'delivered', 'delivery_item_id' => $item->id, 'customer_id' => $delivery->customer_id,
                        'purchase_order_id' => $delivery->purchase_order_id, 'location_id' => null,
                        'warranty_expiry' => Clock::now()->addYear()->toDateString(), 'updated_at' => now(),
                    ]);
                }
            }

            $delivery->status = DeliveryStatus::InTransit;
            $delivery->stock_issued = true;
            $delivery->dispatched_date = $data['dispatched_date'] ?? Clock::today();
            $delivery->vehicle_no = $data['vehicle_no'] ?? $delivery->vehicle_no;
            $delivery->driver_name = $data['driver_name'] ?? $delivery->driver_name;
            $delivery->save();
            $this->audit->log('dispatched', 'deliveries', $delivery, "Delivery {$delivery->number} dispatched; stock issued");

            return $delivery;
        });
    }

    /** Recipient sign-off. Short-delivered quantities are returned to stock. */
    public function confirm(Delivery $delivery, array $data): Delivery
    {
        return DB::transaction(function () use ($delivery, $data) {
            $delivery = Delivery::query()->with('items.product', 'location')->lockForUpdate()->findOrFail($delivery->id);
            if ($delivery->status !== DeliveryStatus::InTransit) {
                throw new BusinessRuleException('Only deliveries in transit can be confirmed.');
            }
            $accepted = collect($data['items'] ?? [])->keyBy('id');
            $short = false;
            foreach ($delivery->items as $item) {
                $qty = $accepted->has($item->id) ? Money::of((string) $accepted[$item->id]['delivered_quantity']) : (string) $item->quantity;
                if (Money::cmp($qty, '0') < 0 || Money::cmp($qty, (string) $item->quantity) > 0) {
                    throw new BusinessRuleException("Accepted quantity for {$item->description} must be between 0 and {$item->quantity}.");
                }
                $shortfall = Money::sub((string) $item->quantity, $qty);
                if (Money::cmp($shortfall, '0') > 0) {
                    $short = true;
                    if ($item->item_type === 'product') {
                        if ($item->product->is_serialized) {
                            throw new BusinessRuleException("Partial acceptance of serialised item {$item->product->sku} is not supported; record a separate delivery.");
                        }
                        $this->inventory->restock($item->product, $delivery->location, $shortfall, $delivery, $delivery->number, 'Not accepted by recipient');
                    }
                }
                $item->delivered_quantity = $qty;
                $item->save();
            }

            $delivery->status = $short ? DeliveryStatus::PartiallyDelivered : DeliveryStatus::Delivered;
            $delivery->delivered_date = $data['delivered_date'] ?? Clock::today();
            $delivery->recipient_name = $data['recipient_name'];
            $delivery->recipient_designation = $data['recipient_designation'] ?? null;
            $delivery->recipient_phone = $data['recipient_phone'] ?? $delivery->recipient_phone;
            if (! empty($data['notes'])) {
                $delivery->notes = trim(($delivery->notes ? $delivery->notes."\n" : '').$data['notes']);
            }
            $delivery->save();

            $this->purchaseOrders->refreshFulfilment($delivery->purchaseOrder()->firstOrFail());
            $this->audit->log('delivered', 'deliveries', $delivery, "Delivery {$delivery->number} confirmed ({$delivery->status->label()}) by {$delivery->recipient_name}");

            return $delivery;
        });
    }

    public function scheduleInstallation(Delivery $delivery, array $data): Installation
    {
        return DB::transaction(function () use ($delivery, $data) {
            $delivery = Delivery::lockForUpdate()->findOrFail($delivery->id);
            $delivery->status->assertCanTransitionTo(DeliveryStatus::InstallationPending);
            $installation = $delivery->installations()->create(Arr::only($data, ['delivery_item_id', 'scheduled_date', 'technician', 'notes']) + ['status' => 'pending']);
            $delivery->status = DeliveryStatus::InstallationPending;
            $delivery->save();
            $this->audit->log('installation_scheduled', 'deliveries', $delivery, 'Installation scheduled');

            return $installation;
        });
    }

    public function completeInstallation(Delivery $delivery, Installation $installation, array $data): Installation
    {
        return DB::transaction(function () use ($delivery, $installation, $data) {
            $delivery = Delivery::lockForUpdate()->findOrFail($delivery->id);
            if ($installation->delivery_id !== $delivery->id || $installation->status === 'completed') {
                throw new BusinessRuleException('This installation cannot be completed.');
            }
            $installation->update([
                'status' => 'completed',
                'completed_date' => $data['completed_date'] ?? Clock::today(),
                'technician' => $data['technician'] ?? $installation->technician,
                'customer_signoff_name' => $data['customer_signoff_name'],
                'notes' => $data['notes'] ?? $installation->notes,
                'completed_by' => Auth::id(),
            ]);
            if (! $delivery->installations()->where('status', 'pending')->exists()) {
                $delivery->status->assertCanTransitionTo(DeliveryStatus::InstallationCompleted);
                $delivery->status = DeliveryStatus::InstallationCompleted;
                $delivery->save();
            }
            $this->audit->log('installation_completed', 'deliveries', $delivery, "Installation completed, signed off by {$data['customer_signoff_name']}");

            return $installation;
        });
    }

    public function complete(Delivery $delivery): Delivery
    {
        return DB::transaction(function () use ($delivery) {
            $delivery = Delivery::lockForUpdate()->findOrFail($delivery->id);
            if ($delivery->requires_installation && $delivery->status === DeliveryStatus::Delivered) {
                throw new BusinessRuleException('This delivery requires installation before it can be completed.');
            }
            $delivery->status->assertCanTransitionTo(DeliveryStatus::Completed);
            $delivery->status = DeliveryStatus::Completed;
            $delivery->save();
            $this->audit->log('completed', 'deliveries', $delivery, "Delivery {$delivery->number} completed");

            return $delivery;
        });
    }

    /** Deletes a delivery that has not yet been dispatched (no stock impact). */
    public function cancel(Delivery $delivery): void
    {
        DB::transaction(function () use ($delivery) {
            $delivery = Delivery::lockForUpdate()->findOrFail($delivery->id);
            if ($delivery->stock_issued || $delivery->status->isDispatched()) {
                throw new BusinessRuleException('Dispatched deliveries cannot be cancelled.');
            }
            $this->audit->log('cancelled', 'deliveries', $delivery, "Delivery {$delivery->number} cancelled before dispatch");
            $delivery->delete();
        });
    }

    /** Authorised over-delivery: raises the deliverable quantity of a PO line. */
    public function authoriseAdjustment(PurchaseOrderItem $item, string $quantity, string $reason): DeliveryAdjustment
    {
        $adj = DeliveryAdjustment::create([
            'purchase_order_item_id' => $item->id, 'additional_quantity' => Money::of($quantity),
            'reason' => $reason, 'approved_by' => Auth::id(),
        ]);
        $this->audit->log('delivery_adjustment', 'purchase_orders', $item->purchaseOrder, "Authorised +{$quantity} on {$item->item_code}: {$reason}");

        return $adj;
    }

    private function consumeAllocation(string $poItemId, InventoryLocation $location, string $qty): void
    {
        $remaining = $qty;
        $allocs = EquipmentAllocation::query()->with('product')->where('purchase_order_item_id', $poItemId)
            ->where('location_id', $location->id)->where('status', 'allocated')->lockForUpdate()->get();
        foreach ($allocs as $a) {
            if (Money::cmp($remaining, '0') <= 0) {
                break;
            }
            $open = Money::sub((string) $a->quantity, (string) $a->fulfilled_quantity);
            $take = Money::min($open, $remaining);
            $a->fulfilled_quantity = Money::add((string) $a->fulfilled_quantity, $take);
            if (Money::cmp((string) $a->fulfilled_quantity, (string) $a->quantity) >= 0) {
                $a->status = 'fulfilled';
            }
            $a->save();
            $this->inventory->changeAllocated($a->product, $location, bcmul($take, '-1', 2));
            $remaining = Money::sub($remaining, $take);
        }
    }
}
