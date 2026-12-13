<?php

namespace App\Http\Resources;

use App\Enums\PurchaseOrderStatus;
use Illuminate\Http\Request;

class PurchaseOrderResource extends BaseResource
{
    protected function extra(Request $request): array
    {
        $u = $request->user();
        $extra = ['status_label' => $this->status->label()];
        if ($this->relationLoaded('items')) {
            $extra['fulfilment'] = [
                'ordered' => (float) $this->items->sum('quantity'),
                'delivered' => (float) $this->items->sum('delivered_quantity'),
                'invoiced' => (float) $this->items->sum('invoiced_quantity'),
            ];
        }
        $extra['actions'] = [
            'allowed_transitions' => $u->hasPermission('purchase_orders.change_status')
                ? array_map(fn ($s) => ['value' => $s->value, 'label' => $s->label()], $this->status->allowedTransitions()) : [],
            'create_delivery' => $u->hasPermission('deliveries.manage') && $this->status->acceptsDeliveries(),
            'create_invoice' => $u->hasPermission('invoices.manage') && ! in_array($this->status, [PurchaseOrderStatus::Pending, PurchaseOrderStatus::Cancelled], true),
            'allocate' => $u->hasPermission('inventory.manage') && $this->status->acceptsDeliveries(),
            'adjust' => $u->hasPermission('purchase_orders.change_status') && $this->status->acceptsDeliveries(),
            'edit' => $u->hasPermission('purchase_orders.manage') && in_array($this->status, [PurchaseOrderStatus::Pending, PurchaseOrderStatus::Confirmed, PurchaseOrderStatus::Processing], true),
        ];

        return $extra;
    }
}
