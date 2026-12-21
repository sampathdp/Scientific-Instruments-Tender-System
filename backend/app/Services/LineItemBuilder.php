<?php

namespace App\Services;

use App\Exceptions\BusinessRuleException;
use App\Models\Product;
use App\Models\Service;
use App\Models\TaxRate;
use App\Support\LineCalculator;
use App\Support\Money;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Turns validated line input into fully priced line rows.
 * Item code, unit, cost and tax rate snapshots always come from the catalogue,
 * and all monetary values are recalculated server-side (client totals are ignored).
 *
 * Sub-items: an input line may carry `children` (one level). The parent's `pricing_mode` decides who is priced:
 *  - own:      the parent carries the price; children are "included" (price 0, cost kept for profitability)
 *  - itemized: each child carries its own price; the parent is a heading (price 0, cost 0)
 * Rows are returned flat (parent first, then its children) so document totals are a plain sum.
 */
class LineItemBuilder
{
    public const MODE_OWN = 'own';

    public const MODE_ITEMIZED = 'itemized';

    /**
     * @param  array<int, array<string, mixed>>  $items
     * @return array<int, array<string, mixed>>  flat rows; `_ref` / `_parent_ref` are temporary keys consumed by persist()
     */
    public function build(array $items, string $documentDiscountPercent = '0'): array
    {
        if (count($items) === 0) {
            throw new BusinessRuleException('At least one line item is required.', ['items' => ['At least one line item is required.']]);
        }

        $all = collect($items)->flatMap(fn ($i) => array_merge([$i], $i['children'] ?? []));
        $products = Product::query()->whereIn('id', $all->where('item_type', 'product')->pluck('product_id')->filter()->unique())->get()->keyBy('id');
        $services = Service::query()->whereIn('id', $all->where('item_type', 'service')->pluck('service_id')->filter()->unique())->get()->keyBy('id');
        $taxRates = TaxRate::query()
            ->whereIn('id', $all->pluck('tax_rate_id')->merge($products->pluck('tax_rate_id'))->merge($services->pluck('tax_rate_id'))->filter()->unique())
            ->get()->keyBy('id');

        $rows = [];
        $ref = 0;
        foreach (array_values($items) as $i => $input) {
            $children = array_values($input['children'] ?? []);
            $mode = $children === [] ? self::MODE_OWN : ($input['pricing_mode'] ?? self::MODE_OWN);
            if (! in_array($mode, [self::MODE_OWN, self::MODE_ITEMIZED], true)) {
                $mode = self::MODE_OWN;
            }

            $parentRef = $ref++;
            $rows[] = $this->row($input, "Line ".($i + 1), $documentDiscountPercent, $products, $services, $taxRates, [
                'pricing_mode' => $mode, 'free' => $mode === self::MODE_ITEMIZED, '_ref' => $parentRef, '_parent_ref' => null,
            ]);

            foreach ($children as $c => $child) {
                $rows[] = $this->row($child, "Line ".($i + 1).'.'.($c + 1), $documentDiscountPercent, $products, $services, $taxRates, [
                    'pricing_mode' => self::MODE_OWN, 'free' => $mode === self::MODE_OWN, '_ref' => $ref++, '_parent_ref' => $parentRef,
                ]);
            }
        }
        foreach ($rows as $n => &$row) {
            $row['sort_order'] = $n;
        }

        return $rows;
    }

    /**
     * Stored flat lines (parent_id based) back to the nested input shape accepted by build(); used by duplicate/revise.
     *
     * @param  iterable<\App\Models\BaseModel>  $items
     * @return array<int, array<string, mixed>>
     */
    public function inputFromItems(iterable $items): array
    {
        $map = fn ($i) => [
            'item_type' => $i->item_type, 'product_id' => $i->product_id, 'service_id' => $i->service_id,
            'description' => $i->description, 'quantity' => $i->quantity, 'unit' => $i->unit, 'unit_cost' => $i->unit_cost,
            'unit_price' => $i->unit_price, 'discount_percent' => $i->discount_percent, 'tax_rate_id' => $i->tax_rate_id,
            'pricing_mode' => $i->pricing_mode,
        ];
        $items = collect($items);
        $byParent = $items->whereNotNull('parent_id')->groupBy('parent_id');

        return $items->whereNull('parent_id')->map(fn ($p) => $map($p) + [
            'children' => ($byParent->get($p->id) ?? collect())->map($map)->values()->all(),
        ])->values()->all();
    }

    /** Insert built rows through a hasMany relation, linking children to their parent's new id. */
    public function persist(HasMany $relation, array $rows): void
    {
        $ids = [];
        foreach ($rows as $row) {
            $ref = $row['_ref'];
            $parentRef = $row['_parent_ref'];
            unset($row['_ref'], $row['_parent_ref']);
            $row['parent_id'] = $parentRef === null ? null : $ids[$parentRef];
            $ids[$ref] = $relation->create($row)->getKey();
        }
    }

    /**
     * @param  array<string, mixed>  $meta  pricing_mode, free (price forced to 0), _ref, _parent_ref
     */
    private function row(array $input, string $label, string $docDiscount, $products, $services, $taxRates, array $meta): array
    {
        $type = $input['item_type'];
        $custom = $type === 'custom';
        $catalogue = match ($type) {
            'product' => $products->get($input['product_id'] ?? ''),
            'service' => $services->get($input['service_id'] ?? ''),
            default => null,
        };
        if (! $custom && ! $catalogue) {
            throw new BusinessRuleException("{$label}: the selected {$type} does not exist.", ['items' => ['Invalid item.']]);
        }
        if ($catalogue && ! $catalogue->is_active) {
            throw new BusinessRuleException("{$label}: {$catalogue->name} is inactive.", ['items' => ['Item is inactive.']]);
        }
        $description = trim((string) ($input['description'] ?? ''));
        if ($custom && $description === '') {
            throw new BusinessRuleException("{$label}: enter a description for the custom item.", ['items' => ['Description is required.']]);
        }

        $taxRateId = array_key_exists('tax_rate_id', $input) ? $input['tax_rate_id'] : $catalogue?->tax_rate_id;
        $tax = $taxRateId ? $taxRates->get($taxRateId) : null;
        if ($taxRateId && ! $tax) {
            throw new BusinessRuleException("{$label}: invalid tax rate.", ['items' => ['Invalid tax rate.']]);
        }

        $free = $meta['free'];
        $row = [
            'item_type' => $type,
            'product_id' => $type === 'product' ? $catalogue->id : null,
            'service_id' => $type === 'service' ? $catalogue->id : null,
            'item_code' => match ($type) { 'product' => $catalogue->sku, 'service' => $catalogue->code, default => '' },
            'description' => $description ?: $catalogue->name,
            'quantity' => Money::of($input['quantity']),
            'unit' => $catalogue?->unit ?? (trim((string) ($input['unit'] ?? '')) ?: 'Nos'),
            'unit_price' => $free ? '0.00' : Money::of($input['unit_price'] ?? $catalogue?->selling_price),
            'discount_percent' => $free ? '0.00' : Money::of($input['discount_percent'] ?? 0),
            'tax_rate_id' => $tax?->id,
            'tax_rate' => $tax ? (string) $tax->rate : '0',
            'unit_cost' => match (true) {
                // A priced-itemized heading has no cost of its own; the children carry it.
                $meta['pricing_mode'] === self::MODE_ITEMIZED => '0.00',
                $type === 'product' => $catalogue->effectiveCost(),
                $type === 'service' => Money::of($catalogue->cost),
                default => Money::of($input['unit_cost'] ?? 0),
            },
            'pricing_mode' => $meta['pricing_mode'],
            '_ref' => $meta['_ref'],
            '_parent_ref' => $meta['_parent_ref'],
        ];

        return $row + LineCalculator::line($row, $docDiscount);
    }
}
