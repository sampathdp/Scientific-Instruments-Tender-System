<?php

namespace App\Http\Requests;

/** Validation rules for priced sales lines. Totals are never accepted from the client. */
trait SalesLineRules
{
    protected function lineRules(bool $required = true): array
    {
        return [
            'items' => [$required ? 'required' : 'sometimes', 'array', 'min:1', 'max:200'],
            // Top-level lines
            'items.*.pricing_mode' => ['nullable', 'in:own,itemized'],
            'items.*.children' => ['nullable', 'array', 'max:50'],
        ] + $this->singleLineRules('items.*') + $this->singleLineRules('items.*.children.*');
    }

    private function singleLineRules(string $p): array
    {
        return [
            "$p.item_type" => ['required', 'in:product,service,custom'],
            "$p.product_id" => ['nullable', "required_if:$p.item_type,product", 'string', 'exists:products,id'],
            "$p.service_id" => ['nullable', "required_if:$p.item_type,service", 'string', 'exists:services,id'],
            "$p.description" => ['nullable', "required_if:$p.item_type,custom", 'string', 'max:2000'],
            "$p.unit" => ['nullable', 'string', 'max:30'],
            "$p.quantity" => ['required', 'numeric', 'gt:0', 'max:999999'],
            "$p.unit_price" => ['nullable', 'numeric', 'min:0', 'max:9999999999'],
            "$p.unit_cost" => ['nullable', 'numeric', 'min:0', 'max:9999999999'],
            "$p.discount_percent" => ['nullable', 'numeric', 'min:0', 'max:100'],
            "$p.tax_rate_id" => ['nullable', 'string', 'exists:tax_rates,id'],
        ];
    }
}
