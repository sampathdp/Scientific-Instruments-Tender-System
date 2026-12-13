<?php

use App\Support\LineCalculator;
use App\Support\Money;

it('rounds money half-up to two decimals', function () {
    expect(Money::of('10.005'))->toBe('10.01')
        ->and(Money::of('10.004'))->toBe('10.00')
        ->and(Money::of(null))->toBe('0.00')
        ->and(Money::add('0.10', '0.20'))->toBe('0.30');
});

it('calculates a line with line discount, document discount and tax', function () {
    // 2 x 865,000 = 1,730,000; 5% line discount = 86,500; taxable 1,643,500; VAT 18% = 295,830.
    $line = LineCalculator::line(['quantity' => '2', 'unit_price' => '865000', 'discount_percent' => '5', 'tax_rate' => '18']);

    expect($line)->toBe([
        'line_subtotal' => '1730000.00',
        'discount_amount' => '86500.00',
        'tax_amount' => '295830.00',
        'line_total' => '1939330.00',
    ]);
});

it('applies the document discount to the amount remaining after the line discount', function () {
    // 1,000 - 10% = 900; document 10% of 900 = 90; total discount 190; taxable 810; no tax.
    $line = LineCalculator::line(['quantity' => '1', 'unit_price' => '1000', 'discount_percent' => '10', 'tax_rate' => '0'], '10');

    expect($line['discount_amount'])->toBe('190.00')
        ->and($line['line_total'])->toBe('810.00');
});

it('sums document totals and cost from the lines', function () {
    $a = LineCalculator::line(['quantity' => '3', 'unit_price' => '100', 'tax_rate' => '18']) + ['quantity' => '3', 'unit_cost' => '60'];
    $b = LineCalculator::line(['quantity' => '1', 'unit_price' => '50', 'tax_rate' => '0']) + ['quantity' => '1', 'unit_cost' => '20'];

    expect(LineCalculator::totals([$a, $b]))->toBe([
        'subtotal' => '350.00',
        'discount_total' => '0.00',
        'tax_total' => '54.00',
        'total' => '404.00',
        'cost_total' => '200.00',
    ]);
});
