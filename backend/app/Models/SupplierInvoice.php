<?php

namespace App\Models;

use App\Models\Concerns\HasAttachments;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class SupplierInvoice extends BaseModel
{
    use HasAttachments;

    protected $casts = [
        'invoice_date' => 'date', 'due_date' => 'date',
        'subtotal' => 'decimal:2', 'tax_total' => 'decimal:2', 'total' => 'decimal:2', 'paid_amount' => 'decimal:2',
    ];

    public function supplier(): BelongsTo { return $this->belongsTo(Supplier::class)->withTrashed(); }
    public function supplierPurchaseOrder(): BelongsTo { return $this->belongsTo(SupplierPurchaseOrder::class)->withTrashed(); }
    public function payments(): HasMany { return $this->hasMany(SupplierPayment::class)->latest('payment_date'); }

    public function outstanding(): string
    {
        return bcsub((string) $this->total, (string) $this->paid_amount, 2);
    }
}
