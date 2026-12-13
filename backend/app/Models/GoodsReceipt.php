<?php

namespace App\Models;

use App\Models\Concerns\HasAttachments;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class GoodsReceipt extends BaseModel
{
    use HasAttachments;

    protected $casts = ['received_date' => 'date'];

    public function supplierPurchaseOrder(): BelongsTo { return $this->belongsTo(SupplierPurchaseOrder::class)->withTrashed(); }
    public function supplier(): BelongsTo { return $this->belongsTo(Supplier::class)->withTrashed(); }
    public function location(): BelongsTo { return $this->belongsTo(InventoryLocation::class, 'location_id'); }
    public function receiver(): BelongsTo { return $this->belongsTo(User::class, 'received_by')->withTrashed(); }
    public function items(): HasMany { return $this->hasMany(GoodsReceiptItem::class); }
}
