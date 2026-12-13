<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\HasMany;

class InventoryLocation extends BaseModel
{
    protected $casts = ['is_default' => 'boolean', 'is_active' => 'boolean'];

    public function stockLevels(): HasMany { return $this->hasMany(StockLevel::class, 'location_id'); }

    public static function default(): self
    {
        return static::query()->where('is_default', true)->first() ?? static::query()->firstOrFail();
    }
}
