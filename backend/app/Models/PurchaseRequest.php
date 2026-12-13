<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PurchaseRequest extends BaseModel
{
    protected $casts = ['request_date' => 'date', 'required_date' => 'date'];

    public function purchaseOrder(): BelongsTo { return $this->belongsTo(PurchaseOrder::class)->withTrashed(); }
    public function requester(): BelongsTo { return $this->belongsTo(User::class, 'requested_by')->withTrashed(); }
    public function items(): HasMany { return $this->hasMany(PurchaseRequestItem::class); }
    public function supplierQuotations(): HasMany { return $this->hasMany(SupplierQuotation::class); }
    public function supplierPurchaseOrders(): HasMany { return $this->hasMany(SupplierPurchaseOrder::class); }
}
