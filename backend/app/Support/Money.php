<?php

namespace App\Support;

/**
 * Decimal-safe arithmetic on numeric strings using bcmath.
 * Floats are never used for money. Rounding is half-up (away from zero) to 2 dp.
 */
final class Money
{
    public const SCALE = 2;

    public static function of(string|int|float|null $value): string
    {
        if ($value === null || $value === '') {
            return '0.00';
        }
        if (is_float($value)) {
            $value = number_format($value, 6, '.', '');
        }

        return self::round((string) $value, self::SCALE);
    }

    public static function round(string $value, int $scale = self::SCALE): string
    {
        $value = trim($value);
        $offset = '0.'.str_repeat('0', $scale).'5';
        $result = str_starts_with($value, '-')
            ? bcsub($value, $offset, $scale)
            : bcadd($value, $offset, $scale);

        return $result === '-0.00' ? '0.00' : $result;
    }

    public static function add(string ...$values): string
    {
        $sum = '0';
        foreach ($values as $v) {
            $sum = bcadd($sum, $v, 6);
        }

        return self::round($sum);
    }

    public static function sub(string $a, string $b): string
    {
        return self::round(bcsub($a, $b, 6));
    }

    public static function mul(string $a, string $b): string
    {
        return self::round(bcmul($a, $b, 8));
    }

    /** $amount × $percent / 100, rounded. */
    public static function percent(string $amount, string $percent): string
    {
        return self::round(bcdiv(bcmul($amount, $percent, 8), '100', 8));
    }

    public static function cmp(string $a, string $b): int
    {
        return bccomp($a, $b, self::SCALE);
    }

    public static function isZero(string $a): bool
    {
        return bccomp($a, '0', self::SCALE) === 0;
    }

    public static function max(string $a, string $b): string
    {
        return self::cmp($a, $b) >= 0 ? $a : $b;
    }

    public static function min(string $a, string $b): string
    {
        return self::cmp($a, $b) <= 0 ? $a : $b;
    }
}
