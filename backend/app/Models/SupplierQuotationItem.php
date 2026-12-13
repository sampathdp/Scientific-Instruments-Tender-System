<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SupplierQuotationItem extends BaseModel
{
    protected $casts = [
        'quantity' => 'decimal:2', 'unit_price' => 'decimal:2', 'tax_rate' => 'decimal:3',
        'tax_amount' => 'decimal:2', 'line_total' => 'decimal:2',
    ];

    public function product(): BelongsTo { return $this->belongsTo(Product::class)->withTrashed(); }
    public function supplierQuotation(): BelongsTo { return $this->belongsTo(SupplierQuotation::class); }
}
