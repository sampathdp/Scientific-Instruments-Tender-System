<?php

use App\Models\EquipmentSerial;
use App\Models\InventoryLocation;
use App\Models\Product;
use App\Models\StockMovement;
use App\Models\Supplier;
use App\Models\SupplierPurchaseOrder;
use App\Services\InventoryService;

/** Draft + issued supplier PO for one product, created via the API as the purchasing officer. */
function issuedSupplierOrder(Product $product, int $qty, string $unitCost): SupplierPurchaseOrder
{
    $spo = test()->postJson('/api/v1/purchasing/supplier-purchase-orders', [
        'supplier_id' => Supplier::query()->orderBy('code')->value('id'),
        'items' => [['product_id' => $product->id, 'quantity' => $qty, 'unit_cost' => $unitCost, 'tax_rate' => 18]],
    ])->assertCreated()->json('data');
    expect($spo['status'])->toBe('draft');
    test()->postJson("/api/v1/purchasing/supplier-purchase-orders/{$spo['id']}/status", ['status' => 'issued'])->assertOk();

    return SupplierPurchaseOrder::with('items')->findOrFail($spo['id']);
}

beforeEach(fn () => actingAsDemo('purchasing'));

it('receives goods partially, posts stock once and updates weighted average cost', function () {
    $product = plainProduct();
    stockUp($product, '10.00'); // 10 units at purchase_price
    $openingCost = (string) $product->fresh()->average_cost;
    $spo = issuedSupplierOrder($product, 20, '1000.00');
    $line = $spo->items->first();

    $grn = test()->postJson("/api/v1/purchasing/supplier-purchase-orders/{$spo->id}/receive", [
        'items' => [['supplier_purchase_order_item_id' => $line->id, 'quantity' => 5]],
    ])->assertCreated()->json('data');

    expect($spo->fresh()->status->value)->toBe('partially_received');
    expect(app(InventoryService::class)->available($product, InventoryLocation::default()))->toBe('15.00');
    // Weighted average: (10 x opening + 5 x 1000) / 15
    $expected = \App\Support\Money::round(bcdiv(bcadd(bcmul('10', $openingCost, 4), '5000', 4), '15', 6));
    expect((string) $product->fresh()->average_cost)->toBe($expected);
    expect(StockMovement::where('source_id', $grn['items'][0]['id'])->count())->toBe(1);

    // Over-receipt is refused.
    test()->postJson("/api/v1/purchasing/supplier-purchase-orders/{$spo->id}/receive", [
        'items' => [['supplier_purchase_order_item_id' => $line->id, 'quantity' => 16]],
    ])->assertStatus(422);

    test()->postJson("/api/v1/purchasing/supplier-purchase-orders/{$spo->id}/receive", [
        'items' => [['supplier_purchase_order_item_id' => $line->id, 'quantity' => 15]],
    ])->assertCreated();
    expect($spo->fresh()->status->value)->toBe('received');
});

it('requires one unique serial per unit for serialised equipment', function () {
    $product = Product::query()->where('is_serialized', true)->orderBy('sku')->firstOrFail();
    $spo = issuedSupplierOrder($product, 2, '500000.00');
    $line = $spo->items->first();
    $url = "/api/v1/purchasing/supplier-purchase-orders/{$spo->id}/receive";

    test()->postJson($url, ['items' => [['supplier_purchase_order_item_id' => $line->id, 'quantity' => 2, 'serial_numbers' => ['SN-1']]]])->assertStatus(422);
    test()->postJson($url, ['items' => [['supplier_purchase_order_item_id' => $line->id, 'quantity' => 2, 'serial_numbers' => ['SN-1', 'SN-1']]]])->assertStatus(422);
    test()->postJson($url, ['items' => [['supplier_purchase_order_item_id' => $line->id, 'quantity' => 2, 'serial_numbers' => ['SN-1', 'SN-2']]]])->assertCreated();

    expect(EquipmentSerial::where('product_id', $product->id)->pluck('serial_number')->sort()->values()->all())->toBe(['SN-1', 'SN-2']);
});

it('cannot receive against a draft supplier PO', function () {
    $product = plainProduct();
    $spo = test()->postJson('/api/v1/purchasing/supplier-purchase-orders', [
        'supplier_id' => Supplier::query()->value('id'),
        'items' => [['product_id' => $product->id, 'quantity' => 1, 'unit_cost' => '10']],
    ])->json('data');

    test()->postJson("/api/v1/purchasing/supplier-purchase-orders/{$spo['id']}/receive", [
        'items' => [['supplier_purchase_order_item_id' => SupplierPurchaseOrder::findOrFail($spo['id'])->items()->value('id'), 'quantity' => 1]],
    ])->assertStatus(422);
});

it('refuses manual adjustments that would make stock negative', function () {
    $product = plainProduct();
    stockUp($product, '2.00');

    test()->postJson('/api/v1/inventory/adjustments', [
        'product_id' => $product->id, 'location_id' => InventoryLocation::default()->id, 'quantity' => -5, 'reason' => 'Damaged',
    ])->assertStatus(422);

    expect(app(InventoryService::class)->available($product, InventoryLocation::default()))->toBe('2.00');
});

it('records supplier invoices and payments without exceeding the balance', function () {
    $product = plainProduct();
    $spo = issuedSupplierOrder($product, 10, '100.00'); // 1,000 + 18% = 1,180
    actingAsDemo('finance');

    $payload = ['supplier_id' => $spo->supplier_id, 'supplier_purchase_order_id' => $spo->id, 'supplier_invoice_number' => 'SUP-INV-77',
        'invoice_date' => now()->toDateString(), 'due_date' => now()->addDays(30)->toDateString(), 'subtotal' => '1000.00', 'tax_total' => '180.00'];
    $inv = test()->postJson('/api/v1/purchasing/supplier-invoices', $payload)->assertCreated()->json('data');
    test()->postJson('/api/v1/purchasing/supplier-invoices', $payload)->assertStatus(422); // duplicate supplier invoice number

    $pay = fn (string $amount, string $ref) => test()->postJson("/api/v1/purchasing/supplier-invoices/{$inv['id']}/payments", [
        'payment_date' => now()->toDateString(), 'method' => 'bank_transfer', 'amount' => $amount, 'reference' => $ref,
    ]);
    $pay('500.00', 'TT-1')->assertCreated();
    $pay('700.00', 'TT-2')->assertStatus(422); // only 680 outstanding
    $pay('680.00', 'TT-2')->assertCreated();
});

it('reports on-hand, available and value in the stock and product lists', function () {
    $product = plainProduct();
    stockUp($product, 7);
    actingAsDemo('admin');

    $row = collect(test()->getJson('/api/v1/inventory/stock?search='.$product->sku)->assertOk()->json('data'))->firstWhere('id', $product->id);
    expect((float) $row['current_stock'])->toBe(7.0)
        ->and((float) $row['available'])->toBe(7.0)
        ->and((float) $row['stock_value'])->toBe(round(7 * (float) $product->purchase_price, 2));

    $listed = collect(test()->getJson('/api/v1/products?search='.$product->sku)->assertOk()->json('data'))->firstWhere('id', $product->id);
    expect((float) $listed['current_stock'])->toBe(7.0);
});
