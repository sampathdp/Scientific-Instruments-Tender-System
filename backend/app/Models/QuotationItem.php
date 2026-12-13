<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;

class QuotationItem extends BaseModel
{
    use Concerns\SalesLine;

    public function quotation(): BelongsTo { return $this->belongsTo(Quotation::class); }
}
