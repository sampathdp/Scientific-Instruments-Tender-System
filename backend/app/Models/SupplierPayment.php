<?php

namespace App\Models;

use App\Enums\PaymentMethod;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SupplierPayment extends BaseModel
{
    protected $casts = ['payment_date' => 'date', 'amount' => 'decimal:2', 'method' => PaymentMethod::class];

    public function supplier(): BelongsTo { return $this->belongsTo(Supplier::class)->withTrashed(); }
    public function supplierInvoice(): BelongsTo { return $this->belongsTo(SupplierInvoice::class); }
}
