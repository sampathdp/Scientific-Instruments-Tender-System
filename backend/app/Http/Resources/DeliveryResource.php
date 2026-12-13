<?php

namespace App\Http\Resources;

use App\Enums\DeliveryStatus as S;
use Illuminate\Http\Request;

class DeliveryResource extends BaseResource
{
    protected function extra(Request $request): array
    {
        $m = $request->user()->hasPermission('deliveries.manage');
        $s = $this->status;

        return [
            'status_label' => $s->label(),
            'actions' => [
                'schedule' => $m && in_array($s, [S::Pending, S::Scheduled], true),
                'dispatch' => $m && $s->canTransitionTo(S::InTransit),
                'confirm' => $m && $s === S::InTransit,
                'schedule_installation' => $m && $s === S::Delivered,
                'complete_installation' => $m && $s === S::InstallationPending,
                'complete' => $m && $s->canTransitionTo(S::Completed) && ! ($this->requires_installation && $s === S::Delivered),
                'cancel' => $m && ! $this->stock_issued && in_array($s, [S::Pending, S::Scheduled], true),
                'invoice' => $request->user()->hasPermission('invoices.manage') && in_array($s, [S::Delivered, S::PartiallyDelivered, S::InstallationPending, S::InstallationCompleted, S::Completed], true),
            ],
        ];
    }
}
