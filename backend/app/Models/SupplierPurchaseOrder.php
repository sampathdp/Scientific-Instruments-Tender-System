<?php

namespace App\Models;

use App\Enums\SupplierPurchaseOrderStatus;
use App\Models\Concerns\HasAttachments;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class SupplierPurchaseOrder extends BaseModel
{
    use HasAttachments, SoftDeletes;

    protected $casts = [
        'status' => SupplierPurchaseOrderStatus::class,
        'order_date' => 'date',
        'expected_date' => 'date',
        'issued_at' => 'datetime',
        'subtotal' => 'decimal:2',
        'tax_total' => 'decimal:2',
        'total' => 'decimal:2',
    ];

    public function supplier(): BelongsTo { return $this->belongsTo(Supplier::class)->withTrashed(); }
    public function supplierQuotation(): BelongsTo { return $this->belongsTo(SupplierQuotation::class); }
    public function purchaseRequest(): BelongsTo { return $this->belongsTo(PurchaseRequest::class); }
    public function purchaseOrder(): BelongsTo { return $this->belongsTo(PurchaseOrder::class)->withTrashed(); }
    public function location(): BelongsTo { return $this->belongsTo(InventoryLocation::class, 'location_id'); }
    public function items(): HasMany { return $this->hasMany(SupplierPurchaseOrderItem::class); }
    public function goodsReceipts(): HasMany { return $this->hasMany(GoodsReceipt::class)->latest(); }
    public function supplierInvoices(): HasMany { return $this->hasMany(SupplierInvoice::class)->latest(); }
}
