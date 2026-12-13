<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class GoodsReceiptItem extends BaseModel
{
    protected $casts = ['quantity' => 'decimal:2', 'unit_cost' => 'decimal:2', 'expiry_date' => 'date'];

    public function product(): BelongsTo { return $this->belongsTo(Product::class)->withTrashed(); }
    public function goodsReceipt(): BelongsTo { return $this->belongsTo(GoodsReceipt::class); }
    public function serials(): HasMany { return $this->hasMany(EquipmentSerial::class); }
}
