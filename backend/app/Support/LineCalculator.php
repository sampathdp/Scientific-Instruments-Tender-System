<?php

namespace App\Support;

/**
 * Single source of truth for sales line and document totals.
 *
 * Per line:
 *   line_subtotal   = quantity × unit_price
 *   line discount   = line_subtotal × line discount%  (+ document discount% applied to the remainder)
 *   taxable         = line_subtotal − discount_amount
 *   tax_amount      = taxable × tax_rate%
 *   line_total      = taxable + tax_amount
 *
 * Document:
 *   subtotal = Σ line_subtotal, discount_total = Σ discount_amount,
 *   tax_total = Σ tax_amount, total = subtotal − discount_total + tax_total,
 *   cost_total = Σ quantity × unit_cost (used only for internal profitability).
 */
final class LineCalculator
{
    /**
     * @param  array{quantity: string|int|float, unit_price: string|int|float, discount_percent?: string|int|float|null, tax_rate?: string|int|float|null, unit_cost?: string|int|float|null}  $line
     * @return array{line_subtotal: string, discount_amount: string, tax_amount: string, line_total: string}
     */
    public static function line(array $line, string $documentDiscountPercent = '0'): array
    {
        $qty = (string) $line['quantity'];
        $price = (string) $line['unit_price'];
        $lineDiscPct = (string) ($line['discount_percent'] ?? '0');
        $taxRate = (string) ($line['tax_rate'] ?? '0');

        $subtotal = Money::mul($qty, $price);
        $lineDiscount = Money::percent($subtotal, $lineDiscPct);
        $afterLine = Money::sub($subtotal, $lineDiscount);
        $docDiscount = Money::percent($afterLine, $documentDiscountPercent);
        $discount = Money::add($lineDiscount, $docDiscount);
        $taxable = Money::sub($subtotal, $discount);
        $tax = Money::percent($taxable, $taxRate);

        return [
            'line_subtotal' => $subtotal,
            'discount_amount' => $discount,
            'tax_amount' => $tax,
            'line_total' => Money::add($taxable, $tax),
        ];
    }

    /**
     * @param  iterable<array<string, mixed>>  $lines  lines that already contain computed fields + quantity/unit_cost
     * @return array{subtotal: string, discount_total: string, tax_total: string, total: string, cost_total: string}
     */
    public static function totals(iterable $lines): array
    {
        $subtotal = $discount = $tax = $cost = '0.00';
        foreach ($lines as $l) {
            $subtotal = Money::add($subtotal, (string) $l['line_subtotal']);
            $discount = Money::add($discount, (string) $l['discount_amount']);
            $tax = Money::add($tax, (string) $l['tax_amount']);
            $cost = Money::add($cost, Money::mul((string) $l['quantity'], (string) ($l['unit_cost'] ?? '0')));
        }

        return [
            'subtotal' => $subtotal,
            'discount_total' => $discount,
            'tax_total' => $tax,
            'total' => Money::add(Money::sub($subtotal, $discount), $tax),
            'cost_total' => $cost,
        ];
    }
}
