<?php

namespace App\Models\Concerns;

use App\Models\Product;
use App\Models\Service;
use App\Models\TaxRate;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Shared casts and relations for priced sales lines (quotation, PO and invoice items). */
trait SalesLine
{
    public function initializeSalesLine(): void
    {
        $this->mergeCasts([
            'quantity' => 'decimal:2',
            'unit_price' => 'decimal:2',
            'discount_percent' => 'decimal:2',
            'tax_rate' => 'decimal:3',
            'line_subtotal' => 'decimal:2',
            'discount_amount' => 'decimal:2',
            'tax_amount' => 'decimal:2',
            'line_total' => 'decimal:2',
            'unit_cost' => 'decimal:2',
        ]);
    }

    public function product(): BelongsTo { return $this->belongsTo(Product::class)->withTrashed(); }
    public function service(): BelongsTo { return $this->belongsTo(Service::class)->withTrashed(); }
    public function taxRateModel(): BelongsTo { return $this->belongsTo(TaxRate::class, 'tax_rate_id'); }
}
