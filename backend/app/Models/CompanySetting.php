<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Cache;

class CompanySetting extends Model
{
    protected $guarded = ['id'];

    protected $casts = [
        'allow_negative_stock' => 'boolean',
        'notification_rules' => 'array',
    ];

    public const DEFAULT_RULES = [
        'quotation_deadline_days' => 3,
        'quotation_expiry_days' => 7,
        'tender_deadline_days' => 5,
        'delivery_deadline_days' => 5,
        'low_stock_enabled' => true,
        'overdue_invoice_enabled' => true,
        'payment_received_enabled' => true,
        'approval_requests_enabled' => true,
    ];

    public static function current(): self
    {
        return Cache::remember('company_settings', 300, fn () => static::query()->firstOrFail());
    }

    public static function flush(): void
    {
        Cache::forget('company_settings');
    }

    public function rule(string $key): mixed
    {
        return ($this->notification_rules ?? [])[$key] ?? self::DEFAULT_RULES[$key] ?? null;
    }
}
