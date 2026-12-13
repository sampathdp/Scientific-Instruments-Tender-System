<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CustomerContact extends BaseModel
{
    protected $casts = ['is_primary' => 'boolean'];

    public function customer(): BelongsTo { return $this->belongsTo(Customer::class); }
}
