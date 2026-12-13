<?php

namespace App\Models;

use App\Enums\DeliveryStatus;
use App\Models\Concerns\HasAttachments;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Delivery extends BaseModel
{
    use HasAttachments;

    protected $casts = [
        'status' => DeliveryStatus::class,
        'scheduled_date' => 'date',
        'dispatched_date' => 'date',
        'delivered_date' => 'date',
        'requires_installation' => 'boolean',
        'stock_issued' => 'boolean',
    ];

    public function purchaseOrder(): BelongsTo { return $this->belongsTo(PurchaseOrder::class)->withTrashed(); }
    public function customer(): BelongsTo { return $this->belongsTo(Customer::class)->withTrashed(); }
    public function location(): BelongsTo { return $this->belongsTo(InventoryLocation::class, 'location_id'); }
    public function creator(): BelongsTo { return $this->belongsTo(User::class, 'created_by')->withTrashed(); }
    public function items(): HasMany { return $this->hasMany(DeliveryItem::class); }
    public function installations(): HasMany { return $this->hasMany(Installation::class); }
}
