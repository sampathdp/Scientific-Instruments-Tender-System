<?php

namespace App\Enums;

enum PurchaseOrderStatus: string
{
    use StatusEnum;

    case Pending = 'pending';
    case Confirmed = 'confirmed';
    case Processing = 'processing';
    case PartiallyDelivered = 'partially_delivered';
    case FullyDelivered = 'fully_delivered';
    case Completed = 'completed';
    case Cancelled = 'cancelled';

    /**
     * Manual transitions only. Partially/Fully Delivered are set automatically
     * by DeliveryService from actual delivered quantities.
     */
    public function allowedTransitions(): array
    {
        return match ($this) {
            self::Pending => [self::Confirmed, self::Cancelled],
            self::Confirmed => [self::Processing, self::Cancelled],
            self::Processing => [self::Cancelled],
            self::PartiallyDelivered => [],
            self::FullyDelivered => [self::Completed],
            self::Completed, self::Cancelled => [],
        };
    }

    public function acceptsDeliveries(): bool
    {
        return in_array($this, [self::Confirmed, self::Processing, self::PartiallyDelivered], true);
    }

    public function isActive(): bool
    {
        return in_array($this, [self::Pending, self::Confirmed, self::Processing, self::PartiallyDelivered, self::FullyDelivered], true);
    }
}
