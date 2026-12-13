<?php

namespace App\Policies;

use App\Models\Quotation;
use App\Models\User;

/**
 * Record-level rule on top of the `quotations.manage` permission:
 * a salesperson may only edit quotations they own or created; approvers and admins may edit any.
 * Workflow state rules (draft-only editing) are enforced in QuotationService.
 */
class QuotationPolicy
{
    public function update(User $user, Quotation $quotation): bool
    {
        if ($user->isSuperAdmin() || $user->hasPermission('quotations.approve')) {
            return true;
        }

        return $user->hasPermission('quotations.manage')
            && in_array($user->id, [$quotation->salesperson_id, $quotation->created_by], true);
    }
}
