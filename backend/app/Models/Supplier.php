<?php

namespace App\Models;

use App\Models\Concerns\HasAttachments;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Supplier extends BaseModel
{
    use HasAttachments, SoftDeletes;

    protected $casts = ['is_active' => 'boolean'];

    public function quotations(): HasMany { return $this->hasMany(SupplierQuotation::class); }
    public function purchaseOrders(): HasMany { return $this->hasMany(SupplierPurchaseOrder::class); }
    public function invoices(): HasMany { return $this->hasMany(SupplierInvoice::class); }
    public function payments(): HasMany { return $this->hasMany(SupplierPayment::class); }
}
