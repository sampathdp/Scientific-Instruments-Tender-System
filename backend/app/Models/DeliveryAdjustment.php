<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DeliveryAdjustment extends BaseModel
{
    protected $casts = ['additional_quantity' => 'decimal:2'];

    public function approver(): BelongsTo { return $this->belongsTo(User::class, 'approved_by')->withTrashed(); }
}
