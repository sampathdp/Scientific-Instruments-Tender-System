<?php

use App\Models\Customer;
use App\Models\InventoryLocation;
use App\Models\Invoice;
use App\Models\PurchaseOrder;
use App\Models\Quotation;
use App\Models\StockMovement;
use App\Services\InventoryService;

/** Create a draft quotation for 10 units of a plain product through the API. */
function draftQuotation(array $overrides = []): array
{
    $product = plainProduct();

    return test()->postJson('/api/v1/quotations', array_merge([
        'customer_id' => Customer::query()->orderBy('code')->value('id'),
        'items' => [['item_type' => 'product', 'product_id' => $product->id, 'quantity' => 10, 'discount_percent' => 5]],
    ], $overrides))->assertCreated()->json('data');
}

/** Walk a quotation from draft to approved through every approval step. */
function approveQuotation(string $id): void
{
    test()->postJson("/api/v1/quotations/{$id}/request-approval")->assertOk()->assertJsonPath('data.status', 'pending_approval');
    test()->postJson("/api/v1/quotations/{$id}/approval/approve")->assertOk()->assertJsonPath('data.status', 'submitted');
    test()->postJson("/api/v1/quotations/{$id}/mark-under-evaluation")->assertOk()->assertJsonPath('data.status', 'under_evaluation');
    test()->postJson("/api/v1/quotations/{$id}/approval/mark-approved")->assertOk()->assertJsonPath('data.status', 'approved');
}

/** Approved quotation converted to a confirmed customer PO; returns the PO with its items. */
function confirmedPurchaseOrder(): PurchaseOrder
{
    $q = draftQuotation();
    approveQuotation($q['id']);
    $po = test()->postJson("/api/v1/quotations/{$q['id']}/convert", ['customer_po_number' => 'HOSP/PO/'.uniqid()])->assertCreated()->json('data');
    test()->postJson("/api/v1/purchase-orders/{$po['id']}/status", ['status' => 'confirmed'])->assertOk();

    return PurchaseOrder::with('items')->findOrFail($po['id']);
}

beforeEach(function () {
    actingAsDemo('admin');
    stockUp(plainProduct(), '100.00');
});

it('recalculates quotation totals on the server and ignores client totals', function () {
    $product = plainProduct();
    $q = draftQuotation(['total' => '1.00', 'subtotal' => '1.00']);

    $expectedSub = bcmul((string) $product->selling_price, '10', 2);
    expect($q['status'])->toBe('draft')
        ->and($q['number'])->toMatch('/^QUO-\d{4}-\d{4}$/')
        ->and($q['subtotal'])->toBe($expectedSub)
        ->and($q['total'])->not->toBe('1.00');

    $stored = Quotation::findOrFail($q['id']);
    expect((string) $stored->total)->toBe($q['total']);
});

it('keeps a revision snapshot and increments the revision number', function () {
    $q = draftQuotation();
    test()->postJson("/api/v1/quotations/{$q['id']}/request-approval")->assertOk();
    test()->postJson("/api/v1/quotations/{$q['id']}/approval/approve")->assertOk();

    $revised = test()->postJson("/api/v1/quotations/{$q['id']}/revise", ['reason' => 'Customer asked for revised pricing'])
        ->assertOk()->json('data');

    expect($revised['revision'])->toBe(1)->and($revised['status'])->toBe('draft');
    expect(Quotation::findOrFail($q['id'])->revisions()->count())->toBeGreaterThanOrEqual(1);
});

it('blocks invalid status transitions', function () {
    $q = draftQuotation();
    test()->postJson("/api/v1/quotations/{$q['id']}/approval/mark-approved")->assertStatus(422);
    test()->postJson("/api/v1/quotations/{$q['id']}/mark-under-evaluation")->assertStatus(422);
});

it('converts an approved quotation to a PO exactly once', function () {
    $q = draftQuotation();
    approveQuotation($q['id']);

    $po = test()->postJson("/api/v1/quotations/{$q['id']}/convert", ['customer_po_number' => 'MOH/PO/2026/001'])
        ->assertCreated()->json('data');
    expect($po['total'])->toBe($q['total'])->and($po['status'])->toBe('pending');

    test()->postJson("/api/v1/quotations/{$q['id']}/convert", ['customer_po_number' => 'MOH/PO/2026/002'])->assertStatus(422);
    expect(PurchaseOrder::where('quotation_id', $q['id'])->count())->toBe(1);
});

it('refuses to convert a quotation that is not approved', function () {
    $q = draftQuotation();
    test()->postJson("/api/v1/quotations/{$q['id']}/convert", ['customer_po_number' => 'X-1'])->assertStatus(422);
});

it('runs partial delivery, stock issue, invoicing and partial payment end to end', function () {
    $po = confirmedPurchaseOrder();
    $item = $po->items->first();
    $product = plainProduct();
    $location = InventoryLocation::default();
    $before = app(InventoryService::class)->available($product, $location);

    // Over-delivery is refused.
    test()->postJson('/api/v1/deliveries', ['purchase_order_id' => $po->id, 'items' => [['purchase_order_item_id' => $item->id, 'quantity' => 11]]])
        ->assertStatus(422);

    // Partial delivery of 4 of 10.
    $delivery = test()->postJson('/api/v1/deliveries', ['purchase_order_id' => $po->id, 'items' => [['purchase_order_item_id' => $item->id, 'quantity' => 4]]])
        ->assertCreated()->json('data');
    test()->postJson("/api/v1/deliveries/{$delivery['id']}/dispatch")->assertOk()->assertJsonPath('data.status', 'in_transit');

    expect(app(InventoryService::class)->available($product, $location))->toBe(bcsub($before, '4', 2));
    // Stock is posted to the ledger once per delivery line.
    $lineIds = \App\Models\DeliveryItem::where('delivery_id', $delivery['id'])->pluck('id');
    expect(StockMovement::whereIn('source_id', $lineIds)->count())->toBe(1);

    test()->postJson("/api/v1/deliveries/{$delivery['id']}/confirm", ['recipient_name' => 'Ward Sister'])
        ->assertOk()->assertJsonPath('data.status', 'delivered');
    expect($po->fresh()->status->value)->toBe('partially_delivered');

    // Only 6 remain: a second delivery of 7 is refused.
    test()->postJson('/api/v1/deliveries', ['purchase_order_id' => $po->id, 'items' => [['purchase_order_item_id' => $item->id, 'quantity' => 7]]])
        ->assertStatus(422);

    // Invoice the delivered 4 units.
    $invoice = test()->postJson('/api/v1/invoices', ['purchase_order_id' => $po->id, 'delivery_id' => $delivery['id']])
        ->assertCreated()->json('data');
    $expected = \App\Support\Money::round(bcdiv(bcmul((string) $po->total, '4', 6), '10', 6));
    expect($invoice['status'])->toBe('draft')->and($invoice['total'])->toBe($expected);

    test()->postJson("/api/v1/invoices/{$invoice['id']}/issue")->assertOk()->assertJsonPath('data.status', 'issued');

    // Partial payment.
    $half = bcdiv($invoice['total'], '2', 2);
    test()->postJson('/api/v1/payments', [
        'customer_id' => $po->customer_id, 'payment_date' => now()->toDateString(), 'method' => 'bank_transfer',
        'bank_reference' => 'BOC-TT-0001', 'amount' => $half,
        'allocations' => [['invoice_id' => $invoice['id'], 'amount' => $half]],
    ])->assertCreated();

    $inv = Invoice::findOrFail($invoice['id']);
    expect($inv->status->value)->toBe('partially_paid')
        ->and($inv->outstanding())->toBe(bcsub($invoice['total'], $half, 2));

    // Same bank reference again is a duplicate.
    test()->postJson('/api/v1/payments', [
        'customer_id' => $po->customer_id, 'payment_date' => now()->toDateString(), 'method' => 'bank_transfer',
        'bank_reference' => 'BOC-TT-0001', 'amount' => '1.00',
        'allocations' => [['invoice_id' => $invoice['id'], 'amount' => '1.00']],
    ])->assertStatus(422);

    // Allocating more than the outstanding balance is refused.
    test()->postJson('/api/v1/payments', [
        'customer_id' => $po->customer_id, 'payment_date' => now()->toDateString(), 'method' => 'bank_transfer',
        'bank_reference' => 'BOC-TT-0002', 'amount' => $invoice['total'],
        'allocations' => [['invoice_id' => $invoice['id'], 'amount' => $invoice['total']]],
    ])->assertStatus(422);

    // Settle the rest.
    $rest = $inv->outstanding();
    test()->postJson('/api/v1/payments', [
        'customer_id' => $po->customer_id, 'payment_date' => now()->toDateString(), 'method' => 'cheque',
        'bank_reference' => 'CHQ-778812', 'amount' => $rest,
        'allocations' => [['invoice_id' => $invoice['id'], 'amount' => $rest]],
    ])->assertCreated();
    expect(Invoice::findOrFail($invoice['id'])->status->value)->toBe('paid');
});

it('makes issued invoices immutable and limits credit notes to the outstanding balance', function () {
    $po = confirmedPurchaseOrder();
    $item = $po->items->first();
    $delivery = test()->postJson('/api/v1/deliveries', ['purchase_order_id' => $po->id, 'items' => [['purchase_order_item_id' => $item->id, 'quantity' => 10]]])->json('data');
    test()->postJson("/api/v1/deliveries/{$delivery['id']}/dispatch")->assertOk();
    test()->postJson("/api/v1/deliveries/{$delivery['id']}/confirm", ['recipient_name' => 'Store Keeper'])->assertOk();
    expect($po->fresh()->status->value)->toBe('fully_delivered');

    $invoice = test()->postJson('/api/v1/invoices', ['purchase_order_id' => $po->id, 'delivery_id' => $delivery['id']])->json('data');
    test()->postJson("/api/v1/invoices/{$invoice['id']}/issue")->assertOk();
    test()->postJson("/api/v1/invoices/{$invoice['id']}/issue")->assertStatus(422);

    // Nothing left to invoice on this PO.
    test()->postJson('/api/v1/invoices', ['purchase_order_id' => $po->id, 'delivery_id' => $delivery['id']])->assertStatus(422);

    $over = bcadd($invoice['total'], '1', 2);
    test()->postJson("/api/v1/invoices/{$invoice['id']}/credit-notes", ['amount' => $over, 'reason' => 'Too much'])->assertStatus(422);
    test()->postJson("/api/v1/invoices/{$invoice['id']}/credit-notes", ['amount' => '1000.00', 'reason' => 'Price concession'])->assertCreated();

    expect(Invoice::findOrFail($invoice['id'])->outstanding())->toBe(bcsub($invoice['total'], '1000.00', 2));
});

it('does not issue stock beyond what is available', function () {
    $po = confirmedPurchaseOrder();
    $item = $po->items->first();
    $product = plainProduct();
    // Remove all but 3 units.
    $available = app(InventoryService::class)->available($product, InventoryLocation::default());
    \Illuminate\Support\Facades\DB::transaction(function () use ($product, $available) {
        $src = new StockMovement();
        $src->id = (string) \Illuminate\Support\Str::ulid();
        app(InventoryService::class)->adjust($product, InventoryLocation::default(), '-'.bcsub($available, '3', 2), $src, 'Test write-off');
    });

    $delivery = test()->postJson('/api/v1/deliveries', ['purchase_order_id' => $po->id, 'items' => [['purchase_order_item_id' => $item->id, 'quantity' => 5]]])->json('data');
    test()->postJson("/api/v1/deliveries/{$delivery['id']}/dispatch")->assertStatus(422);
    expect(app(InventoryService::class)->available($product, InventoryLocation::default()))->toBe('3.00');
});
