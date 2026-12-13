<?php

namespace App\Models;

use App\Models\Concerns\HasAttachments;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Product extends BaseModel
{
    use HasAttachments, SoftDeletes;

    protected $casts = [
        'purchase_price' => 'decimal:2',
        'average_cost' => 'decimal:2',
        'selling_price' => 'decimal:2',
        'min_stock_level' => 'decimal:2',
        'is_serialized' => 'boolean',
        'track_batches' => 'boolean',
        'is_active' => 'boolean',
    ];

    public function category(): BelongsTo { return $this->belongsTo(ProductCategory::class, 'category_id'); }
    public function taxRate(): BelongsTo { return $this->belongsTo(TaxRate::class); }
    public function stockLevels(): HasMany { return $this->hasMany(StockLevel::class); }
    public function movements(): HasMany { return $this->hasMany(StockMovement::class); }
    public function serials(): HasMany { return $this->hasMany(EquipmentSerial::class); }

    /** Adds current_stock and allocated_stock aggregates without N+1 queries. */
    public function scopeWithStock(Builder $query): Builder
    {
        return $query->withSum('stockLevels as current_stock', 'quantity')
            ->withSum('stockLevels as allocated_stock', 'allocated_quantity');
    }

    /** Cost used for profitability: weighted average cost once stock was received, else list purchase price. */
    public function effectiveCost(): string
    {
        return bccomp((string) $this->average_cost, '0', 2) > 0 ? (string) $this->average_cost : (string) $this->purchase_price;
    }
}
