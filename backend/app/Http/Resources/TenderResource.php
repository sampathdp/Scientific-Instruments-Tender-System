<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;

class TenderResource extends BaseResource
{
    protected function extra(Request $request): array
    {
        return [
            'status_label' => $this->status->label(),
            'allowed_transitions' => $request->user()->hasPermission('tenders.manage')
                ? array_map(fn ($s) => ['value' => $s->value, 'label' => $s->label()], $this->status->allowedTransitions()) : [],
        ];
    }
}
