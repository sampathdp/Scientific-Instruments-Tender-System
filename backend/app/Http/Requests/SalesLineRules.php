<?php

namespace App\Http\Requests;

/** Validation rules for priced sales lines. Totals are never accepted from the client. */
trait SalesLineRules
{
    protected function lineRules(bool $required = true): array
    {
        return [
            'items' => [$required ? 'required' : 'sometimes', 'array', 'min:1', 'max:200'],
            'items.*.item_type' => ['required', 'in:product,service'],
            'items.*.product_id' => ['nullable', 'required_if:items.*.item_type,product', 'string', 'exists:products,id'],
            'items.*.service_id' => ['nullable', 'required_if:items.*.item_type,service', 'string', 'exists:services,id'],
            'items.*.description' => ['nullable', 'string', 'max:500'],
            'items.*.quantity' => ['required', 'numeric', 'gt:0', 'max:999999'],
            'items.*.unit_price' => ['nullable', 'numeric', 'min:0', 'max:9999999999'],
            'items.*.discount_percent' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'items.*.tax_rate_id' => ['nullable', 'string', 'exists:tax_rates,id'],
        ];
    }
}
