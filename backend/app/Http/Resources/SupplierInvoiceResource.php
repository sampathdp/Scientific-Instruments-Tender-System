<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;

class SupplierInvoiceResource extends BaseResource
{
    protected function extra(Request $request): array
    {
        return [
            'outstanding' => $this->outstanding(),
            'actions' => ['record_payment' => $request->user()->hasPermission('supplier_payments.manage') && in_array($this->status, ['unpaid', 'partially_paid'], true)],
        ];
    }
}
