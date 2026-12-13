<?php

namespace App\Models;

class TaxRate extends BaseModel
{
    protected $casts = ['rate' => 'decimal:3', 'is_default' => 'boolean', 'is_active' => 'boolean'];
}
