<?php

namespace App\Models;

use App\Enums\QuotationStatus;
use App\Models\Concerns\HasAttachments;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

class Quotation extends BaseModel
{
    use HasAttachments, SoftDeletes;

    protected $casts = [
        'status' => QuotationStatus::class,
        'quotation_date' => 'date',
        'submission_deadline' => 'datetime',
        'expiry_date' => 'date',
        'approved_at' => 'datetime',
        'submitted_at' => 'datetime',
        'discount_percent' => 'decimal:2',
        'subtotal' => 'decimal:2',
        'discount_total' => 'decimal:2',
        'tax_total' => 'decimal:2',
        'total' => 'decimal:2',
        'cost_total' => 'decimal:2',
    ];

    public function customer(): BelongsTo { return $this->belongsTo(Customer::class)->withTrashed(); }
    public function tender(): BelongsTo { return $this->belongsTo(Tender::class)->withTrashed(); }
    public function contact(): BelongsTo { return $this->belongsTo(CustomerContact::class, 'contact_id'); }
    public function salesperson(): BelongsTo { return $this->belongsTo(User::class, 'salesperson_id')->withTrashed(); }
    public function approver(): BelongsTo { return $this->belongsTo(User::class, 'approved_by')->withTrashed(); }
    public function creator(): BelongsTo { return $this->belongsTo(User::class, 'created_by')->withTrashed(); }
    public function items(): HasMany { return $this->hasMany(QuotationItem::class)->orderBy('sort_order'); }
    public function revisions(): HasMany { return $this->hasMany(QuotationRevision::class)->orderByDesc('revision'); }
    public function purchaseOrder(): HasOne { return $this->hasOne(PurchaseOrder::class); }
    public function duplicatedFrom(): BelongsTo { return $this->belongsTo(Quotation::class, 'duplicated_from_id'); }

    public function displayNumber(): string
    {
        return $this->revision > 0 ? "{$this->number} Rev.{$this->revision}" : $this->number;
    }
}
