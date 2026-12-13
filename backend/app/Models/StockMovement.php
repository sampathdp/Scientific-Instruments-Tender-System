<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;

class StockMovement extends BaseModel
{
    public const UPDATED_AT = null;

    protected $casts = [
        'quantity' => 'decimal:2', 'unit_cost' => 'decimal:2', 'balance_after' => 'decimal:2',
        'moved_at' => 'datetime', 'created_at' => 'datetime',
    ];

    public function product(): BelongsTo { return $this->belongsTo(Product::class)->withTrashed(); }
    public function location(): BelongsTo { return $this->belongsTo(InventoryLocation::class, 'location_id'); }
    public function creator(): BelongsTo { return $this->belongsTo(User::class, 'created_by')->withTrashed(); }
}
