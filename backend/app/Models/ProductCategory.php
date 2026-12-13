<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\HasMany;

class ProductCategory extends BaseModel
{
    public function products(): HasMany { return $this->hasMany(Product::class, 'category_id'); }
    public function services(): HasMany { return $this->hasMany(Service::class, 'category_id'); }
}
