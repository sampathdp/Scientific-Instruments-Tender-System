<?php

namespace App\Http\Resources;

use App\Enums\InvoiceStatus as S;
use Illuminate\Http\Request;

class InvoiceResource extends BaseResource
{
    protected function extra(Request $request): array
    {
        $u = $request->user();
        $s = $this->status;

        return [
            'status_label' => $s->label(),
            'outstanding' => $this->outstanding(),
            'actions' => [
                'issue' => $u->hasPermission('invoices.issue') && $s === S::Draft,
                'cancel' => $u->hasPermission('invoices.issue') && $s->canTransitionTo(S::Cancelled) && (float) $this->paid_amount == 0.0 && (float) $this->credited_amount == 0.0,
                'credit_note' => $u->hasPermission('credit_notes.manage') && $s->isOpen(),
                'record_payment' => $u->hasPermission('payments.manage') && $s->acceptsPayments(),
            ],
        ];
    }
}
