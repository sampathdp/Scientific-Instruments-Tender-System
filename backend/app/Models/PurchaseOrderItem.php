<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PurchaseOrderItem extends BaseModel
{
    use Concerns\SalesLine;

    protected $casts = ['delivered_quantity' => 'decimal:2', 'invoiced_quantity' => 'decimal:2'];

    public function purchaseOrder(): BelongsTo { return $this->belongsTo(PurchaseOrder::class); }
    public function deliveryItems(): HasMany { return $this->hasMany(DeliveryItem::class); }
    public function adjustments(): HasMany { return $this->hasMany(DeliveryAdjustment::class); }
}
