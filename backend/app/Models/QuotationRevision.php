<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;

class QuotationRevision extends BaseModel
{
    public const UPDATED_AT = null;

    protected $casts = ['snapshot' => 'array', 'total' => 'decimal:2', 'created_at' => 'datetime'];

    public function quotation(): BelongsTo { return $this->belongsTo(Quotation::class); }
    public function creator(): BelongsTo { return $this->belongsTo(User::class, 'created_by')->withTrashed(); }
}
