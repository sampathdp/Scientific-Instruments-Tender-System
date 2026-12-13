<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SupplierPurchaseOrderItem extends BaseModel
{
    protected $casts = [
        'quantity' => 'decimal:2', 'received_quantity' => 'decimal:2', 'unit_cost' => 'decimal:2',
        'tax_rate' => 'decimal:3', 'tax_amount' => 'decimal:2', 'line_total' => 'decimal:2',
    ];

    public function product(): BelongsTo { return $this->belongsTo(Product::class)->withTrashed(); }
    public function supplierPurchaseOrder(): BelongsTo { return $this->belongsTo(SupplierPurchaseOrder::class); }
}
