<?php

namespace App\Models;

use App\Enums\TenderStatus;
use App\Models\Concerns\HasAttachments;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Tender extends BaseModel
{
    use HasAttachments, SoftDeletes;

    protected $casts = [
        'status' => TenderStatus::class,
        'submission_date' => 'date',
        'opening_date' => 'datetime',
        'deadline' => 'datetime',
        'estimated_value' => 'decimal:2',
        'bid_security_amount' => 'decimal:2',
        'awarded_value' => 'decimal:2',
        'status_changed_at' => 'datetime',
    ];

    public function customer(): BelongsTo { return $this->belongsTo(Customer::class)->withTrashed(); }
    public function salesperson(): BelongsTo { return $this->belongsTo(User::class, 'salesperson_id')->withTrashed(); }
    public function quotations(): HasMany { return $this->hasMany(Quotation::class)->orderByDesc('created_at'); }
    public function purchaseOrders(): HasMany { return $this->hasMany(PurchaseOrder::class); }
}
