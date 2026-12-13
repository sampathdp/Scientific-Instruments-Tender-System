<?php

namespace App\Models;

use App\Enums\InstitutionType;
use App\Models\Concerns\HasAttachments;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Customer extends BaseModel
{
    use HasAttachments, HasFactory, SoftDeletes;

    protected $casts = [
        'institution_type' => InstitutionType::class,
        'credit_limit' => 'decimal:2',
        'is_active' => 'boolean',
    ];

    public function contacts(): HasMany { return $this->hasMany(CustomerContact::class); }
    public function addresses(): HasMany { return $this->hasMany(CustomerAddress::class); }
    public function tenders(): HasMany { return $this->hasMany(Tender::class); }
    public function quotations(): HasMany { return $this->hasMany(Quotation::class); }
    public function purchaseOrders(): HasMany { return $this->hasMany(PurchaseOrder::class); }
    public function invoices(): HasMany { return $this->hasMany(Invoice::class); }
    public function payments(): HasMany { return $this->hasMany(Payment::class); }
}
