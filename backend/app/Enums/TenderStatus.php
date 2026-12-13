<?php

namespace App\Enums;

enum TenderStatus: string
{
    use StatusEnum;

    case Identified = 'identified';
    case Preparing = 'preparing';
    case Submitted = 'submitted';
    case UnderEvaluation = 'under_evaluation';
    case Awarded = 'awarded';
    case Lost = 'lost';
    case Cancelled = 'cancelled';

    public function allowedTransitions(): array
    {
        return match ($this) {
            self::Identified => [self::Preparing, self::Cancelled],
            self::Preparing => [self::Submitted, self::Cancelled],
            self::Submitted => [self::UnderEvaluation, self::Awarded, self::Lost, self::Cancelled],
            self::UnderEvaluation => [self::Awarded, self::Lost, self::Cancelled],
            self::Awarded, self::Lost, self::Cancelled => [],
        };
    }

    public function isOpen(): bool
    {
        return in_array($this, [self::Identified, self::Preparing, self::Submitted, self::UnderEvaluation], true);
    }
}
