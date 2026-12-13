<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Installation extends BaseModel
{
    protected $casts = ['scheduled_date' => 'date', 'completed_date' => 'date'];

    public function delivery(): BelongsTo { return $this->belongsTo(Delivery::class); }
    public function deliveryItem(): BelongsTo { return $this->belongsTo(DeliveryItem::class); }
    public function completedBy(): BelongsTo { return $this->belongsTo(User::class, 'completed_by')->withTrashed(); }
}
