<?php

namespace App\Models;

use App\Enums\PurchaseOrderStatus;
use App\Models\Concerns\HasAttachments;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class PurchaseOrder extends BaseModel
{
    use HasAttachments, SoftDeletes;

    protected $casts = [
        'status' => PurchaseOrderStatus::class,
        'po_date' => 'date',
        'delivery_deadline' => 'date',
        'confirmed_at' => 'datetime',
        'completed_at' => 'datetime',
        'discount_percent' => 'decimal:2',
        'subtotal' => 'decimal:2',
        'discount_total' => 'decimal:2',
        'tax_total' => 'decimal:2',
        'total' => 'decimal:2',
        'cost_total' => 'decimal:2',
    ];

    public function customer(): BelongsTo { return $this->belongsTo(Customer::class)->withTrashed(); }
    public function quotation(): BelongsTo { return $this->belongsTo(Quotation::class)->withTrashed(); }
    public function tender(): BelongsTo { return $this->belongsTo(Tender::class)->withTrashed(); }
    public function salesperson(): BelongsTo { return $this->belongsTo(User::class, 'salesperson_id')->withTrashed(); }
    public function creator(): BelongsTo { return $this->belongsTo(User::class, 'created_by')->withTrashed(); }
    public function items(): HasMany { return $this->hasMany(PurchaseOrderItem::class)->orderBy('sort_order'); }
    public function deliveries(): HasMany { return $this->hasMany(Delivery::class)->latest(); }
    public function invoices(): HasMany { return $this->hasMany(Invoice::class)->latest(); }
    public function statusHistory(): HasMany { return $this->hasMany(PurchaseOrderStatusHistory::class)->orderByDesc('created_at'); }
    public function supplierPurchaseOrders(): HasMany { return $this->hasMany(SupplierPurchaseOrder::class); }
    public function allocations(): HasMany { return $this->hasMany(EquipmentAllocation::class); }
}
