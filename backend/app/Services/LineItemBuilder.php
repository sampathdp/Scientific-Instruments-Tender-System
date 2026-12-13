<?php

namespace App\Services;

use App\Exceptions\BusinessRuleException;
use App\Models\Product;
use App\Models\Service;
use App\Models\TaxRate;
use App\Support\LineCalculator;
use App\Support\Money;

/**
 * Turns validated line input into fully priced line rows.
 * Item code, unit, cost and tax rate snapshots always come from the catalogue,
 * and all monetary values are recalculated server-side (client totals are ignored).
 */
class LineItemBuilder
{
    /**
     * @param  array<int, array<string, mixed>>  $items
     * @return array<int, array<string, mixed>>
     */
    public function build(array $items, string $documentDiscountPercent = '0'): array
    {
        if (count($items) === 0) {
            throw new BusinessRuleException('At least one line item is required.', ['items' => ['At least one line item is required.']]);
        }

        $productIds = collect($items)->where('item_type', 'product')->pluck('product_id')->filter()->unique();
        $serviceIds = collect($items)->where('item_type', 'service')->pluck('service_id')->filter()->unique();
        $taxIds = collect($items)->pluck('tax_rate_id')->filter()->unique();

        $products = Product::query()->whereIn('id', $productIds)->get()->keyBy('id');
        $services = Service::query()->whereIn('id', $serviceIds)->get()->keyBy('id');
        $taxRates = TaxRate::query()
            ->whereIn('id', $taxIds->merge($products->pluck('tax_rate_id'))->merge($services->pluck('tax_rate_id'))->filter()->unique())
            ->get()->keyBy('id');

        $rows = [];
        foreach (array_values($items) as $i => $input) {
            $type = $input['item_type'];
            $catalogue = $type === 'product' ? $products->get($input['product_id'] ?? '') : $services->get($input['service_id'] ?? '');
            if (! $catalogue) {
                throw new BusinessRuleException("Line ".($i + 1).": the selected {$type} does not exist.", ["items.$i" => ['Invalid item.']]);
            }
            if (! $catalogue->is_active) {
                throw new BusinessRuleException("Line ".($i + 1).": {$catalogue->name} is inactive.", ["items.$i" => ['Item is inactive.']]);
            }

            $taxRateId = array_key_exists('tax_rate_id', $input) ? $input['tax_rate_id'] : $catalogue->tax_rate_id;
            $tax = $taxRateId ? $taxRates->get($taxRateId) : null;
            if ($taxRateId && ! $tax) {
                throw new BusinessRuleException("Line ".($i + 1).': invalid tax rate.', ["items.$i.tax_rate_id" => ['Invalid tax rate.']]);
            }

            $row = [
                'item_type' => $type,
                'product_id' => $type === 'product' ? $catalogue->id : null,
                'service_id' => $type === 'service' ? $catalogue->id : null,
                'item_code' => $type === 'product' ? $catalogue->sku : $catalogue->code,
                'description' => trim((string) ($input['description'] ?? '')) ?: $catalogue->name,
                'quantity' => Money::of($input['quantity']),
                'unit' => $catalogue->unit,
                'unit_price' => Money::of($input['unit_price'] ?? $catalogue->selling_price),
                'discount_percent' => Money::of($input['discount_percent'] ?? 0),
                'tax_rate_id' => $tax?->id,
                'tax_rate' => $tax ? (string) $tax->rate : '0',
                'unit_cost' => $type === 'product' ? $catalogue->effectiveCost() : Money::of($catalogue->cost),
                'sort_order' => $i,
            ];

            $rows[] = $row + LineCalculator::line($row, $documentDiscountPercent);
        }

        return $rows;
    }
}
