<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class Service extends BaseModel
{
    use SoftDeletes;

    protected $casts = ['selling_price' => 'decimal:2', 'cost' => 'decimal:2', 'is_active' => 'boolean'];

    public function category(): BelongsTo { return $this->belongsTo(ProductCategory::class, 'category_id'); }
    public function taxRate(): BelongsTo { return $this->belongsTo(TaxRate::class); }
}
