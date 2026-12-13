<?php

namespace App\Enums;

enum QuotationStatus: string
{
    use StatusEnum;

    case Draft = 'draft';
    case PendingApproval = 'pending_approval';
    case Submitted = 'submitted';
    case UnderEvaluation = 'under_evaluation';
    case Approved = 'approved';
    case Rejected = 'rejected';
    case Expired = 'expired';
    case Cancelled = 'cancelled';

    public function allowedTransitions(): array
    {
        return match ($this) {
            self::Draft => [self::PendingApproval, self::Cancelled],
            self::PendingApproval => [self::Submitted, self::Draft, self::Cancelled],
            self::Submitted => [self::UnderEvaluation, self::Approved, self::Rejected, self::Expired, self::Cancelled],
            self::UnderEvaluation => [self::Approved, self::Rejected, self::Expired, self::Cancelled],
            self::Approved, self::Rejected, self::Expired, self::Cancelled => [],
        };
    }

    public function isEditable(): bool
    {
        return $this === self::Draft;
    }

    /** States from which a new revision may be raised. */
    public function canRevise(): bool
    {
        return in_array($this, [self::PendingApproval, self::Submitted, self::UnderEvaluation, self::Rejected], true);
    }
}
