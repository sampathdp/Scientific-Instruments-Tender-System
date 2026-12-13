<?php

namespace App\Enums;

enum InvoiceStatus: string
{
    use StatusEnum;

    case Draft = 'draft';
    case Issued = 'issued';
    case PartiallyPaid = 'partially_paid';
    case Paid = 'paid';
    case Overdue = 'overdue';
    case Cancelled = 'cancelled';

    public function allowedTransitions(): array
    {
        return match ($this) {
            self::Draft => [self::Issued, self::Cancelled],
            self::Issued => [self::PartiallyPaid, self::Paid, self::Overdue, self::Cancelled],
            self::Overdue => [self::PartiallyPaid, self::Paid],
            self::PartiallyPaid => [self::Paid, self::Overdue],
            self::Paid, self::Cancelled => [],
        };
    }

    public function acceptsPayments(): bool
    {
        return in_array($this, [self::Issued, self::PartiallyPaid, self::Overdue], true);
    }

    public function isOpen(): bool
    {
        return $this->acceptsPayments();
    }
}
