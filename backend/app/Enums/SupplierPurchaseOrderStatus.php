<?php

namespace App\Enums;

enum SupplierPurchaseOrderStatus: string
{
    use StatusEnum;

    case Draft = 'draft';
    case Issued = 'issued';
    case PartiallyReceived = 'partially_received';
    case Received = 'received';
    case Closed = 'closed';
    case Cancelled = 'cancelled';

    public function allowedTransitions(): array
    {
        return match ($this) {
            self::Draft => [self::Issued, self::Cancelled],
            self::Issued => [self::Cancelled],
            self::PartiallyReceived => [self::Closed],
            self::Received => [self::Closed],
            self::Closed, self::Cancelled => [],
        };
    }

    public function acceptsReceipts(): bool
    {
        return in_array($this, [self::Issued, self::PartiallyReceived], true);
    }
}
