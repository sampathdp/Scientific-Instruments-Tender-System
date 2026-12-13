<?php

namespace App\Models;

use App\Enums\InvoiceStatus;
use App\Models\Concerns\HasAttachments;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Invoice extends BaseModel
{
    use HasAttachments;

    protected $casts = [
        'status' => InvoiceStatus::class,
        'invoice_date' => 'date',
        'due_date' => 'date',
        'issued_at' => 'datetime',
        'cancelled_at' => 'datetime',
        'discount_percent' => 'decimal:2',
        'subtotal' => 'decimal:2',
        'discount_total' => 'decimal:2',
        'tax_total' => 'decimal:2',
        'total' => 'decimal:2',
        'cost_total' => 'decimal:2',
        'paid_amount' => 'decimal:2',
        'credited_amount' => 'decimal:2',
    ];

    public function customer(): BelongsTo { return $this->belongsTo(Customer::class)->withTrashed(); }
    public function purchaseOrder(): BelongsTo { return $this->belongsTo(PurchaseOrder::class)->withTrashed(); }
    public function delivery(): BelongsTo { return $this->belongsTo(Delivery::class); }
    public function creator(): BelongsTo { return $this->belongsTo(User::class, 'created_by')->withTrashed(); }
    public function issuer(): BelongsTo { return $this->belongsTo(User::class, 'issued_by')->withTrashed(); }
    public function items(): HasMany { return $this->hasMany(InvoiceItem::class)->orderBy('sort_order'); }
    public function allocations(): HasMany { return $this->hasMany(PaymentAllocation::class); }
    public function creditNotes(): HasMany { return $this->hasMany(CreditNote::class); }

    /** Amount still due = total − payments − credit notes. */
    public function outstanding(): string
    {
        return bcsub(bcsub((string) $this->total, (string) $this->paid_amount, 2), (string) $this->credited_amount, 2);
    }
}
