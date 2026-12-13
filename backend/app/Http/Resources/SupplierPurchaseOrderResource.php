<?php

namespace App\Http\Resources;

use App\Enums\SupplierPurchaseOrderStatus as S;
use Illuminate\Http\Request;

class SupplierPurchaseOrderResource extends BaseResource
{
    protected function extra(Request $request): array
    {
        $u = $request->user();

        return [
            'status_label' => $this->status->label(),
            'actions' => [
                'issue' => $u->hasPermission('purchasing.manage') && $this->status === S::Draft,
                'cancel' => $u->hasPermission('purchasing.manage') && $this->status->canTransitionTo(S::Cancelled),
                'close' => $u->hasPermission('purchasing.manage') && $this->status->canTransitionTo(S::Closed),
                'receive' => $u->hasPermission('inventory.receive') && $this->status->acceptsReceipts(),
                'record_invoice' => $u->hasPermission('supplier_payments.manage') && $this->status !== S::Draft && $this->status !== S::Cancelled,
            ],
        ];
    }
}
