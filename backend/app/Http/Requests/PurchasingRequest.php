<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

/**
 * One FormRequest for the purchasing workflow; the rule set is chosen from the route name
 * (purchasing.{set}.*) so each endpoint validates against its own rules.
 */
class PurchasingRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $name = (string) $this->route()?->getName();
        $set = match (true) {
            str_contains($name, 'purchase-requests') => 'purchaseRequest',
            str_contains($name, 'supplier-quotations') => 'supplierQuotation',
            str_contains($name, 'receive') => 'goodsReceipt',
            str_contains($name, 'supplier-purchase-orders') => 'supplierPurchaseOrder',
            str_contains($name, 'supplier-payments'), str_contains($name, 'pay') => 'supplierPayment',
            str_contains($name, 'supplier-invoices') => 'supplierInvoice',
            default => throw new \LogicException("No purchasing rules for route {$name}"),
        };

        return PurchasingRules::{$set}();
    }
}
