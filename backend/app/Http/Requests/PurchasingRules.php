<?php

namespace App\Http\Requests;

/** Rule sets for the purchasing workflow, grouped to keep related validation together. */
final class PurchasingRules
{
    public static function purchaseRequest(): array
    {
        return [
            'purchase_order_id' => ['nullable', 'string', 'exists:purchase_orders,id'],
            'request_date' => ['nullable', 'date'],
            'required_date' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.product_id' => ['required', 'string', 'exists:products,id'],
            'items.*.quantity' => ['required', 'numeric', 'gt:0'],
            'items.*.notes' => ['nullable', 'string', 'max:500'],
        ];
    }

    public static function supplierQuotation(): array
    {
        return [
            'supplier_id' => ['required', 'string', 'exists:suppliers,id'],
            'purchase_request_id' => ['nullable', 'string', 'exists:purchase_requests,id'],
            'supplier_reference' => ['nullable', 'string', 'max:100'],
            'quotation_date' => ['required', 'date'],
            'valid_until' => ['nullable', 'date', 'after_or_equal:quotation_date'],
            'lead_time_days' => ['nullable', 'integer', 'min:0', 'max:365'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.product_id' => ['required', 'string', 'exists:products,id'],
            'items.*.description' => ['nullable', 'string', 'max:500'],
            'items.*.quantity' => ['required', 'numeric', 'gt:0'],
            'items.*.unit_price' => ['required', 'numeric', 'min:0'],
            'items.*.tax_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
        ];
    }

    public static function supplierPurchaseOrder(): array
    {
        return [
            'supplier_id' => ['required', 'string', 'exists:suppliers,id'],
            'supplier_quotation_id' => ['nullable', 'string', 'exists:supplier_quotations,id'],
            'purchase_request_id' => ['nullable', 'string', 'exists:purchase_requests,id'],
            'purchase_order_id' => ['nullable', 'string', 'exists:purchase_orders,id'],
            'order_date' => ['nullable', 'date'],
            'expected_date' => ['nullable', 'date'],
            'location_id' => ['nullable', 'string', 'exists:inventory_locations,id'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'items' => ['required_without:supplier_quotation_id', 'array'],
            'items.*.product_id' => ['required', 'string', 'exists:products,id'],
            'items.*.description' => ['nullable', 'string', 'max:500'],
            'items.*.quantity' => ['required', 'numeric', 'gt:0'],
            'items.*.unit_cost' => ['required', 'numeric', 'min:0'],
            'items.*.tax_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
        ];
    }

    public static function goodsReceipt(): array
    {
        return [
            'received_date' => ['nullable', 'date', 'before_or_equal:tomorrow'],
            'location_id' => ['nullable', 'string', 'exists:inventory_locations,id'],
            'supplier_delivery_ref' => ['nullable', 'string', 'max:100'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.supplier_purchase_order_item_id' => ['required', 'string'],
            'items.*.quantity' => ['required', 'numeric', 'min:0'],
            'items.*.batch_number' => ['nullable', 'string', 'max:60'],
            'items.*.expiry_date' => ['nullable', 'date'],
            'items.*.serial_numbers' => ['nullable', 'array'],
            'items.*.serial_numbers.*' => ['string', 'max:100'],
        ];
    }

    public static function supplierInvoice(): array
    {
        return [
            'supplier_id' => ['required', 'string', 'exists:suppliers,id'],
            'supplier_purchase_order_id' => ['nullable', 'string', 'exists:supplier_purchase_orders,id'],
            'supplier_invoice_number' => ['required', 'string', 'max:100'],
            'invoice_date' => ['required', 'date'],
            'due_date' => ['required', 'date', 'after_or_equal:invoice_date'],
            'subtotal' => ['required', 'numeric', 'gt:0'],
            'tax_total' => ['nullable', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ];
    }

    public static function supplierPayment(): array
    {
        return [
            'payment_date' => ['required', 'date'],
            'method' => ['required', 'in:bank_transfer,cheque,cash,other'],
            'amount' => ['required', 'numeric', 'gt:0'],
            'reference' => ['nullable', 'string', 'max:100'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ];
    }
}
