<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PurchaseOrderStatusHistory extends BaseModel
{
    public const UPDATED_AT = null;

    protected $table = 'purchase_order_status_history';

    protected $casts = ['created_at' => 'datetime'];

    public function changedBy(): BelongsTo { return $this->belongsTo(User::class, 'changed_by')->withTrashed(); }
}
