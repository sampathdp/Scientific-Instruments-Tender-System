<?php

namespace App\Enums;

enum DeliveryStatus: string
{
    use StatusEnum;

    case Pending = 'pending';
    case Scheduled = 'scheduled';
    case InTransit = 'in_transit';
    case PartiallyDelivered = 'partially_delivered';
    case Delivered = 'delivered';
    case InstallationPending = 'installation_pending';
    case InstallationCompleted = 'installation_completed';
    case Completed = 'completed';

    public function allowedTransitions(): array
    {
        return match ($this) {
            self::Pending => [self::Scheduled, self::InTransit],
            self::Scheduled => [self::InTransit, self::Pending],
            self::InTransit => [self::Delivered, self::PartiallyDelivered],
            self::PartiallyDelivered => [self::Completed],
            self::Delivered => [self::InstallationPending, self::Completed],
            self::InstallationPending => [self::InstallationCompleted],
            self::InstallationCompleted => [self::Completed],
            self::Completed => [],
        };
    }

    /** Stock has physically left the warehouse in these states. */
    public function isDispatched(): bool
    {
        return ! in_array($this, [self::Pending, self::Scheduled], true);
    }
}
