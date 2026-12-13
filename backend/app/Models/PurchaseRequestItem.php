<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PurchaseRequestItem extends BaseModel
{
    protected $casts = ['quantity' => 'decimal:2'];

    public function product(): BelongsTo { return $this->belongsTo(Product::class)->withTrashed(); }
}
