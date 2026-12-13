<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class DeliveryItem extends BaseModel
{
    protected $casts = ['quantity' => 'decimal:2', 'delivered_quantity' => 'decimal:2', 'unit_cost' => 'decimal:2'];

    public function delivery(): BelongsTo { return $this->belongsTo(Delivery::class); }
    public function purchaseOrderItem(): BelongsTo { return $this->belongsTo(PurchaseOrderItem::class); }
    public function product(): BelongsTo { return $this->belongsTo(Product::class)->withTrashed(); }
    public function service(): BelongsTo { return $this->belongsTo(Service::class)->withTrashed(); }
    public function serials(): HasMany { return $this->hasMany(EquipmentSerial::class, 'delivery_item_id'); }
}
