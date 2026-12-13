<?php

namespace App\Support;

use Carbon\CarbonImmutable;

/** Business-date helpers. Timestamps are stored in UTC; business "today" is in the company timezone. */
final class Clock
{
    public static function tz(): string
    {
        return (string) config('app.display_timezone', 'Asia/Colombo');
    }

    public static function now(): CarbonImmutable
    {
        return CarbonImmutable::now(self::tz());
    }

    public static function today(): string
    {
        return self::now()->toDateString();
    }
}
