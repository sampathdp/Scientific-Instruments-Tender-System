<?php

namespace App\Http\Resources;

use App\Enums\QuotationStatus;
use Illuminate\Http\Request;

class QuotationResource extends BaseResource
{
    protected function extra(Request $request): array
    {
        $u = $request->user();
        $s = $this->status;
        $manage = $u->hasPermission('quotations.manage');
        $approve = $u->hasPermission('quotations.approve');
        $converted = $this->relationLoaded('purchaseOrder') ? $this->purchaseOrder !== null : null;

        return [
            'display_number' => $this->displayNumber(),
            'status_label' => $s->label(),
            'actions' => [
                'edit' => $manage && $s->isEditable(),
                'request_approval' => $manage && $s === QuotationStatus::Draft,
                'approve' => $approve && $s === QuotationStatus::PendingApproval,
                'return_to_draft' => $approve && $s === QuotationStatus::PendingApproval,
                'mark_under_evaluation' => $manage && $s === QuotationStatus::Submitted,
                'mark_approved' => $approve && in_array($s, [QuotationStatus::Submitted, QuotationStatus::UnderEvaluation], true),
                'mark_rejected' => $manage && in_array($s, [QuotationStatus::Submitted, QuotationStatus::UnderEvaluation], true),
                'revise' => $manage && $s->canRevise(),
                'cancel' => $manage && $s->canTransitionTo(QuotationStatus::Cancelled),
                'duplicate' => $manage,
                'convert' => $u->hasPermission('purchase_orders.manage') && $s === QuotationStatus::Approved && $converted === false,
            ],
        ];
    }
}
